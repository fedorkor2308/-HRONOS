import crypto from 'crypto';
import Invitation, { INVITE_DAYS } from '../models/invitation.model.js';
import { trySendEmail, escapeHtml } from '../utils/email.js';


function newToken() {
    return crypto.randomBytes(32).toString('hex');   // 64 random hex chars, impossible to guess
}


// one pending invite per calendar + email: inviting again renews the old one instead of making a second
async function createOrRenewInvitation({ calendar, email, invitedBy }) {
    const existing = await Invitation.findOne({ calendar: calendar._id, email: email.toLowerCase().trim(), status: 'pending' });
    if (existing) {
        existing.token = newToken();   // old link stops working
        existing.invitedBy = invitedBy._id;
        // explicit date: undefined would $unset the field (defaults apply only to new docs),
        // and without expiresAt the TTL index never deletes the invite and the link never expires
        existing.expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
        await existing.save();
        return existing;
    }
    return Invitation.create({ calendar: calendar._id, email, invitedBy: invitedBy._id, token: newToken() });
}


async function sendCalendarInvite(invitation, calendar, inviter) {
    const link = `${process.env.CLIENT_URL}/invitations/${invitation.token}`;
    return trySendEmail({
        to: invitation.email,
        subject: `${inviter.login} invited you to the calendar "${calendar.name}"`,
        html: `<p><b>${escapeHtml(inviter.login)}</b> invited you to the calendar <b>${escapeHtml(calendar.name)}</b> in Chronos.</p>
               <p><a href="${link}">Open the invitation</a></p>
               <p>No account yet? Register with this email address first. The link is valid for 7 days.</p>`,
    });
}


// "Wed, 10 Dec 2026, 14:00" in the given timezone
function formatDate(date, timezone, allDay) {
    const options = allDay
        ? { dateStyle: 'full', timeZone: 'UTC' }   // all-day dates are stored at UTC midnight
        : { dateStyle: 'full', timeStyle: 'short', timeZone: timezone };
    return new Intl.DateTimeFormat('en-GB', options).format(date);
}


// arrangement invitees get an email with the details (no account needed)
async function sendEventInvites(event, emails, inviter, calendarName, shareToken) {
    const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const link = shareToken ? `${baseUrl}/events/shared/${shareToken}` : '';
    const when = event.allDay
        ? formatDate(event.start, inviter.timezone, true)
        : `${formatDate(event.start, inviter.timezone)} - ${formatDate(event.end, inviter.timezone)} (${inviter.timezone})`;
    const results = await Promise.all(emails.map(email => trySendEmail({
        to: email,
        subject: `Invitation: ${event.title}`,
        html: `<p><b>${escapeHtml(inviter.login)}</b> invited you to <b>${escapeHtml(event.title)}</b>.</p>
               <p>When: ${escapeHtml(when)}</p>
               ${event.location ? `<p>Where: ${escapeHtml(event.location)}</p>` : ''}
               ${event.description ? `<p>${escapeHtml(event.description)}</p>` : ''}
               <p>Calendar: ${escapeHtml(calendarName)}</p>
               ${link ? `<p><a href="${link}">Open event and add to your calendar</a></p>` : ''}`,
    })));
    return emails.map((email, i) => ({ email, ...results[i] }));
}


async function sendSharedEventLink(event, email, sender, shareToken) {
    const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const link = `${baseUrl}/events/shared/${shareToken}`;
    const when = event.allDay
        ? formatDate(event.start, sender.timezone, true)
        : (event.type === 'reminder' || String(event.end) === String(event.start)
            ? `${formatDate(event.start, sender.timezone)} (${sender.timezone})`
            : `${formatDate(event.start, sender.timezone)} - ${formatDate(event.end, sender.timezone)} (${sender.timezone})`);
    return trySendEmail({
        to: email,
        subject: `${sender.login} shared an event with you: "${event.title}"`,
        html: `<p><b>${escapeHtml(sender.login)}</b> shared an event with you in Chronos: <b>${escapeHtml(event.title)}</b>.</p>
               <p>When: ${escapeHtml(when)}</p>
               ${event.location ? `<p>Where: ${escapeHtml(event.location)}</p>` : ''}
               ${event.description ? `<p>${escapeHtml(event.description)}</p>` : ''}
               <p><a href="${link}">Open shared event</a></p>`,
    });
}


export { createOrRenewInvitation, sendCalendarInvite, sendEventInvites, sendSharedEventLink };