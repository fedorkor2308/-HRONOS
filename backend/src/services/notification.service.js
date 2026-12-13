import Event from '../models/event.model.js';
import User from '../models/user.model.js';
import Calendar from '../models/calendar.model.js';
import { trySendEmail, escapeHtml } from '../utils/email.js';


const INTERVAL_MS = Number(process.env.NOTIFY_INTERVAL_MS) || 60000;   // check once a minute
const BATCH = 50;   // max emails per check, the rest waits for the next minute
let timer = null;
let running = false;


function formatTime(event, timezone) {
    const options = event.allDay
        ? { dateStyle: 'full', timeZone: 'UTC' }   // all-day dates are stored at UTC midnight
        : { dateStyle: 'full', timeStyle: 'short', timeZone: timezone || 'UTC' };
    return new Intl.DateTimeFormat('en-GB', options).format(event.start);
}


async function sendReminder(event) {
    const [user, calendar] = await Promise.all([
        User.findById(event.creator, 'email login timezone emailNotifications'),
        Calendar.findById(event.calendar, 'name'),
    ]);
    if (!user || !calendar) return false;   // user or calendar deleted in the meantime
    if (user.emailNotifications === false) return false;
    const when = formatTime(event, user.timezone);
    await trySendEmail({
        to: user.email,
        subject: `Reminder: ${event.title}`,
        html: `<p>Hi ${escapeHtml(user.login)},</p>
               <p>this is your reminder for <b>${escapeHtml(event.title)}</b>.</p>
               <p>When: ${escapeHtml(when)}${event.allDay ? ' (all day)' : ` (${escapeHtml(user.timezone)})`}</p>
               ${event.location ? `<p>Where: ${escapeHtml(event.location)}</p>` : ''}
               ${event.description ? `<p>${escapeHtml(event.description)}</p>` : ''}
               <p>Calendar: ${escapeHtml(calendar.name)}</p>`,
    });
    return true;
}


// one check: take due events one by one and mark each as sent in the SAME atomic step
// (findOneAndUpdate), so even two backend instances never send the same reminder twice
async function checkDue() {
    if (running) return;   // the previous check is still sending emails
    running = true;
    try {
        for (let i = 0; i < BATCH; i++) {
            const event = await Event.findOneAndUpdate(
                { notifyAt: { $lte: new Date() }, notifiedAt: null },
                { $set: { notifiedAt: new Date() } },
                { sort: { notifyAt: 1 } },
            );
            if (!event) break;   // nothing more is due
            const sent = await sendReminder(event);
            if (sent) console.log(`Reminder sent: "${event.title}" (${event._id})`);
        }
    }
    catch (err) { console.error('Notification check failed:', err.message); }   // never crash the server
    finally { running = false; }
}


function startNotificationJob() {
    timer = setInterval(checkDue, INTERVAL_MS);
    checkDue();   // also once right away (e.g. reminders that became due while the server was off)
    console.log(`Notification job started (every ${INTERVAL_MS / 1000} s)`);
}


function stopNotificationJob() {
    clearInterval(timer);
}


export { startNotificationJob, stopNotificationJob, checkDue };