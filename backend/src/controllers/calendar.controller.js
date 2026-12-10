import CalendarMember from '../models/calendarMember.model.js';
import User from '../models/user.model.js';
import { holidayCalendar } from '../services/holiday.service.js';
import { createCalendar, toCalendarView, findUserCalendars, deleteCalendar } from '../services/calendar.service.js';


// copies only allowed fields from the body, so nobody can send { isMain: true } or { owner: ... }
function pick(body, fields) {
    const result = {};
    for (const f of fields) {
        if (body[f] !== undefined) result[f] = body[f];
    }
    return result;
}


async function getMyCalendars(req, res, next) {
    try {
        const [calendars, user] = await Promise.all([
            findUserCalendars(req.user.id),
            User.findById(req.user.id, 'country'),
        ]);
        res.json([...calendars, holidayCalendar(user?.country || 'UA')]);   // virtual holidays calendar always last
    }
    catch (err) { next(err); }
}


async function createNewCalendar(req, res, next) {
    try {
        const data = pick(req.body, ['name', 'description', 'color']);
        if (typeof data.name !== 'string' || !data.name.trim()) {
            return res.status(400).json({ error: 'Name is required.' });
        }
        const calendar = await createCalendar(req.user.id, data);
        const membership = await CalendarMember.findOne({ calendar: calendar._id, user: req.user.id });
        res.status(201).json(toCalendarView(calendar, membership));
    }
    catch (err) { next(err); }
}


async function getCalendar(req, res) {   // req.calendar and req.membership come from requireCalendarRole
    res.json(toCalendarView(req.calendar, req.membership));
}


async function updateCalendar(req, res, next) {   // owner only: shared settings
    try {
        const data = pick(req.body, ['name', 'description', 'color']);
        if (data.name !== undefined && (typeof data.name !== 'string' || !data.name.trim())) {
            return res.status(400).json({ error: 'Name cannot be empty.' });
        }
        req.calendar.set(data);
        await req.calendar.save();   // save() runs schema validators (color format, lengths)
        res.json(toCalendarView(req.calendar, req.membership));
    }
    catch (err) { next(err); }
}


async function removeCalendar(req, res, next) {   // owner only
    try {
        if (req.calendar.isMain) return res.status(400).json({ error: 'The main calendar cannot be deleted.' });
        await deleteCalendar(req.calendar._id);
        res.status(204).send();
    }
    catch (err) { next(err); }
}


async function updateMySettings(req, res, next) {   // any member: own color and hidden, affects only this user
    try {
        const data = pick(req.body, ['color', 'hidden']);
        if (data.hidden !== undefined && typeof data.hidden !== 'boolean') {
            return res.status(400).json({ error: 'Hidden must be true or false.' });
        }
        if (data.hidden && req.calendar.isMain && req.membership.role === 'owner') {   // others may hide my main calendar from their view
            return res.status(400).json({ error: 'Your main calendar cannot be hidden.' });
        }
        req.membership.set(data);   // color: null resets to the calendar color
        await req.membership.save();
        res.json(toCalendarView(req.calendar, req.membership));
    }
    catch (err) { next(err); }
}


async function getMembers(req, res, next) {
    try {
        const members = await CalendarMember.find({ calendar: req.calendar._id })
            .populate('user', 'login fullName email')   // second argument = only these user fields
            .sort({ role: -1, createdAt: 1 });   // owner first ("owner" > "member" alphabetically)
        res.json(members.map(m => ({
            user: m.user,
            role: m.role,
            color: m.color || req.calendar.color,
        })));
    }
    catch (err) { next(err); }
}


// owner removes someone, or a member removes themselves (= leave the calendar)
async function removeMember(req, res, next) {
    try {
        const isSelf = req.params.userId === String(req.user.id);
        if (!isSelf && req.membership.role !== 'owner') {
            return res.status(403).json({ error: 'Only the owner can remove other members.' });
        }
        const target = await CalendarMember.findOne({ calendar: req.calendar._id, user: req.params.userId });
        if (!target) return res.status(404).json({ error: 'Member not found.' });
        if (target.role === 'owner') {
            return res.status(400).json({ error: 'The owner cannot leave. Delete the calendar instead.' });
        }
        await target.deleteOne();
        res.status(204).send();
    }
    catch (err) { next(err); }
}


export { getMyCalendars, createNewCalendar, getCalendar, updateCalendar, removeCalendar, updateMySettings, getMembers, removeMember };