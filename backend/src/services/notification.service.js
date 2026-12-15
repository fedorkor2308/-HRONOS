import Event from '../models/event.model.js';
import User from '../models/user.model.js';
import Calendar from '../models/calendar.model.js';
import { trySendEmail, escapeHtml } from '../utils/email.js';


const INTERVAL_MS = Number(process.env.NOTIFY_INTERVAL_MS) || 60000;   // check once a minute
const BATCH = 50;   // max emails per check, the rest waits for the next minute
const RETRY_DELAYS_MIN = [1, 5, 15, 60];   // wait before attempt 2, 3, 4, 5 (smtp down, gmail daily limit...)
const MAX_ATTEMPTS = RETRY_DELAYS_MIN.length + 1;
let timer = null;
let running = false;


function formatTime(event, timezone) {
    const options = event.allDay
        ? { dateStyle: 'full', timeZone: 'UTC' }   // all-day dates are stored at UTC midnight
        : { dateStyle: 'full', timeStyle: 'short', timeZone: timezone || 'UTC' };
    return new Intl.DateTimeFormat('en-GB', options).format(event.start);
}


// returns 'sent', 'skipped' (nobody to send to / user turned emails off) or 'failed' (try again later)
async function sendReminder(event, mailer) {
    const [user, calendar] = await Promise.all([
        User.findById(event.creator, 'email login timezone emailNotifications'),
        Calendar.findById(event.calendar, 'name'),
    ]);
    if (!user || !calendar) return 'skipped';   // user or calendar deleted in the meantime
    if (user.emailNotifications === false) return 'skipped';
    const when = formatTime(event, user.timezone);
    const mail = await mailer({
        to: user.email,
        subject: `Reminder: ${event.title}`,
        html: `<p>Hi ${escapeHtml(user.login)},</p>
               <p>this is your reminder for <b>${escapeHtml(event.title)}</b>.</p>
               <p>When: ${escapeHtml(when)}${event.allDay ? ' (all day)' : ` (${escapeHtml(user.timezone)})`}</p>
               ${event.location ? `<p>Where: ${escapeHtml(event.location)}</p>` : ''}
               ${event.description ? `<p>${escapeHtml(event.description)}</p>` : ''}
               <p>Calendar: ${escapeHtml(calendar.name)}</p>`,
    });
    return mail.sent ? 'sent' : 'failed';
}


// email did not go out: take the "sent" mark back and plan the next attempt (or give up after MAX_ATTEMPTS)
async function releaseFailed(event) {
    const attempts = (event.notifyAttempts || 0) + 1;
    const delayMin = RETRY_DELAYS_MIN[attempts - 1];
    await Event.updateOne({ _id: event._id }, {
        $set: {
            notifiedAt: null,
            notifyAttempts: attempts,
            notifyRetryAt: delayMin ? new Date(Date.now() + delayMin * 60000) : null,
        },
    });
    if (attempts >= MAX_ATTEMPTS) console.error(`Reminder NOT delivered after ${attempts} attempts: "${event.title}" (${event._id})`);
    else console.error(`Reminder failed, retry in ${delayMin} min: "${event.title}" (${event._id})`);
}


// one check: take due events one by one and mark each as sent in the SAME atomic step
// (findOneAndUpdate), so even two backend instances never send the same reminder twice;
// if the email fails, the mark is taken back and the event is retried later
// mailer is a parameter so tests can pass a fake one instead of real smtp
async function checkDue({ mailer = trySendEmail } = {}) {
    if (running) return;   // the previous check is still sending emails
    running = true;
    try {
        for (let i = 0; i < BATCH; i++) {
            const now = new Date();
            const event = await Event.findOneAndUpdate(
                {
                    notifyAt: { $lte: now },
                    notifiedAt: null,
                    notifyAttempts: { $not: { $gte: MAX_ATTEMPTS } },   // $not also matches old events without the field
                    notifyRetryAt: { $not: { $gt: now } },   // no retry time, or it has come
                },
                { $set: { notifiedAt: now } },
                { sort: { notifyAt: 1 } },
            );
            if (!event) break;   // nothing more is due
            const result = await sendReminder(event, mailer);
            if (result === 'sent') console.log(`Reminder sent: "${event.title}" (${event._id})`);
            else if (result === 'failed') await releaseFailed(event);
            // 'skipped' keeps the mark: there is nothing to send, so no retries
        }
    }
    catch (err) { console.error('Notification check failed:', err.message); }   // never crash the server
    finally { running = false; }
}


function startNotificationJob() {
    timer = setInterval(() => checkDue(), INTERVAL_MS);
    checkDue();   // also once right away (e.g. reminders that became due while the server was off)
    console.log(`Notification job started (every ${INTERVAL_MS / 1000} s)`);
}


function stopNotificationJob() {
    clearInterval(timer);
}


export { startNotificationJob, stopNotificationJob, checkDue, MAX_ATTEMPTS };