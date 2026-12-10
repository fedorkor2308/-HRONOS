import User from '../models/user.model.js';
import Invitation from '../models/invitation.model.js';
import CalendarMember from '../models/calendarMember.model.js';
import { createOrRenewInvitation, sendCalendarInvite } from '../services/invitation.service.js';


function publicView(inv) {   // never send the token back, it's only in the email
    return {
        _id: inv._id,
        email: inv.email,
        status: inv.status,
        expiresAt: inv.expiresAt,
        createdAt: inv.createdAt,
    };
}


// POST /api/calendars/:id/invitations   (owner only, checked by requireCalendarRole)
async function inviteToCalendar(req, res, next) {
    try {
        const { email } = req.body;
        if (typeof email !== 'string' || !email.trim()) return res.status(400).json({ error: 'Email is required.' });
        const invitedUser = await User.findOne({ email: email.toLowerCase().trim() });
        if (invitedUser && await CalendarMember.exists({ calendar: req.calendar._id, user: invitedUser._id })) {
            return res.status(409).json({ error: 'This user is already a member.' });
        }
        const inviter = await User.findById(req.user.id);
        const invitation = await createOrRenewInvitation({ calendar: req.calendar, email, invitedBy: inviter });
        const mail = await sendCalendarInvite(invitation, req.calendar, inviter);
        res.status(201).json({ ...publicView(invitation), emailSent: mail.sent, previewUrl: mail.previewUrl });
    }
    catch (err) { next(err); }
}


// GET /api/calendars/:id/invitations   (owner only): pending invites of this calendar
async function getCalendarInvitations(req, res, next) {
    try {
        const list = await Invitation.find({ calendar: req.calendar._id, status: 'pending' }).sort({ createdAt: -1 });
        res.json(list.map(publicView));
    }
    catch (err) { next(err); }
}


// loads a pending, not expired invitation by token; sends the error itself and returns null if not usable
async function findUsable(token, res) {
    const inv = await Invitation.findOne({ token }).populate('calendar', 'name color').populate('invitedBy', 'login');
    if (!inv || !inv.calendar) {
        res.status(404).json({ error: 'Invitation not found or expired.' });
        return null;
    }
    if (inv.expiresAt < new Date()) {   // TTL deletion is not instant, so check the date too
        res.status(410).json({ error: 'Invitation has expired.' });
        return null;
    }
    return inv;
}


// GET /api/invitations/:token   (public): what the invitation page shows before login
async function getInvitation(req, res, next) {
    try {
        const inv = await findUsable(req.params.token, res);
        if (!inv) return;
        res.json({
            ...publicView(inv),
            calendar: { _id: inv.calendar._id, name: inv.calendar.name, color: inv.calendar.color },
            invitedBy: inv.invitedBy?.login,
        });
    }
    catch (err) { next(err); }
}


// accept/decline: only the person the email was sent to (logged in with that email) can answer
async function answer(req, res, next, accept) {
    try {
        const inv = await findUsable(req.params.token, res);
        if (!inv) return;
        if (inv.status !== 'pending') return res.status(409).json({ error: `Invitation was already ${inv.status}.` });
        const user = await User.findById(req.user.id);
        if (!user || user.email !== inv.email) {
            return res.status(403).json({ error: `This invitation is for ${inv.email}. Log in with that email.` });
        }
        if (accept && !await CalendarMember.exists({ calendar: inv.calendar._id, user: user._id })) {
            await CalendarMember.create({ calendar: inv.calendar._id, user: user._id, role: 'member' });
        }
        inv.status = accept ? 'accepted' : 'declined';
        await inv.save();
        res.json({ status: inv.status, calendar: { _id: inv.calendar._id, name: inv.calendar.name } });
    }
    catch (err) { next(err); }
}


async function acceptInvitation(req, res, next) {
    return answer(req, res, next, true);
}


async function declineInvitation(req, res, next) {
    return answer(req, res, next, false);
}


export { inviteToCalendar, getCalendarInvitations, getInvitation, acceptInvitation, declineInvitation };