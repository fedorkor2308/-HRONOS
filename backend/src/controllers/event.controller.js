import mongoose from 'mongoose';
import Event, { TYPES, MODELS } from '../models/event.model.js';
import CalendarMember from '../models/calendarMember.model.js';
import User from '../models/user.model.js';
import Calendar from '../models/calendar.model.js';
import { sendEventInvites } from '../services/invitation.service.js';
import { addColors, canEdit, escapeRegex } from '../services/event.service.js';
import { HOLIDAYS_ID, getHolidayEvents } from '../services/holiday.service.js';


const BASE_FIELDS = ['title', 'description', 'start', 'end', 'allDay', 'tag', 'notifyBefore'];
const TYPE_FIELDS = {   // extra fields each type accepts, anything else in the body is ignored
    arrangement: ['location', 'invitees'],
    reminder: ['remindAt'],
    task: ['done', 'priority'],
};
const MAX_RANGE_DAYS = 400;   // year view needs ~366, more is probably a mistake or abuse
const SEARCH_LIMIT = 50;


function pick(body, fields) {
    const result = {};
    for (const f of fields) {
        if (body[f] !== undefined) result[f] = body[f];
    }
    return result;
}


function listParam(value) {   // "a,b,c" -> ['a', 'b', 'c'], empty -> null
    if (typeof value !== 'string' || !value.trim()) return null;
    return value.split(',').map(v => v.trim()).filter(Boolean);
}


// GET /api/events?from=&to=&calendars=id1,id2&types=task,reminder&tag=work&q=exam
// from/to: required for the calendar views, optional when searching with q
// calendars: which calendars to show, default = all my calendars that are not hidden
async function getEvents(req, res, next) {
    try {
        const { from, to, tag, q } = req.query;
        const search = typeof q === 'string' ? q.trim() : '';
        const filter = {};

        if (from || to || !search) {
            const fromDate = new Date(from);
            const toDate = new Date(to);
            if (isNaN(fromDate) || isNaN(toDate)) {
                return res.status(400).json({ error: 'from and to must be valid dates (e.g. 2026-12-01T00:00:00Z).' });
            }
            if (toDate <= fromDate) return res.status(400).json({ error: 'to must be after from.' });
            if (toDate - fromDate > MAX_RANGE_DAYS * 24 * 60 * 60 * 1000) {
                return res.status(400).json({ error: `Range can be at most ${MAX_RANGE_DAYS} days.` });
            }
            filter.start = { $lt: toDate };   // overlaps the range: starts before it ends...
            filter.end = { $gte: fromDate };   // ...and ends after it starts (catches multi-day events)
        }

        const memberships = await CalendarMember.find({ user: req.user.id });
        const requested = listParam(req.query.calendars);
        if (requested && requested.some(id => id !== HOLIDAYS_ID && !mongoose.isValidObjectId(id))) {
            return res.status(400).json({ error: 'Invalid calendar id.' });
        }
        const allowed = memberships
            .filter(m => requested ? requested.includes(String(m.calendar)) : !m.hidden)   // only calendars I'm a member of
            .map(m => m.calendar);
        filter.calendar = { $in: allowed };

        const types = listParam(req.query.types);
        if (types) {
            if (types.some(t => !TYPES.includes(t))) {
                return res.status(400).json({ error: `types can be: ${TYPES.join(', ')}.` });
            }
            filter.type = { $in: types };
        }
        if (typeof tag === 'string' && tag.trim()) filter.tag = tag.trim().toLowerCase();
        if (search) filter.title = { $regex: escapeRegex(search), $options: 'i' };   // "meet" finds "Team meeting"

        let query = Event.find(filter).populate('creator', 'login fullName').sort({ start: 1 });
        if (search) query = query.limit(SEARCH_LIMIT);
        const events = await addColors(await query);

        // holidays (virtual calendar): only in range views, not in search, not when filtering by type/tag,
        // and only if no calendars were chosen or "holidays" is one of them
        const wantHolidays = filter.start && !search && !types && !filter.tag && (!requested || requested.includes(HOLIDAYS_ID));
        if (wantHolidays) {
            const user = await User.findById(req.user.id, 'country');
            const holidays = await getHolidayEvents(user?.country || 'UA', filter.end.$gte, filter.start.$lt);
            events.push(...holidays);
            events.sort((a, b) => new Date(a.start) - new Date(b.start));
        }
        res.json(events);
    }
    catch (err) { next(err); }
}


// arrangements: email only the invitees that were just added (not everyone again on every edit)
// returns [{ email, sent, previewUrl }] or null when there is nobody new
async function notifyNewInvitees(event, oldInvitees, userId) {
    if (event.type !== 'arrangement') return null;
    const added = [...new Set(event.invitees)].filter(email => !oldInvitees.includes(email));
    if (!added.length) return null;
    const [inviter, calendar] = await Promise.all([
        User.findById(userId, 'login timezone'),
        Calendar.findById(event.calendar, 'name'),
    ]);
    return sendEventInvites(event, added, inviter, calendar.name);
}


async function createEvent(req, res, next) {
    try {
        const { type, calendar } = req.body;
        if (!TYPES.includes(type)) return res.status(400).json({ error: `Type must be one of: ${TYPES.join(', ')}.` });
        if (!mongoose.isValidObjectId(calendar)) return res.status(400).json({ error: 'Calendar is required.' });
        const membership = await CalendarMember.findOne({ calendar, user: req.user.id });
        if (!membership) return res.status(403).json({ error: 'You are not a member of this calendar.' });

        const data = pick(req.body, [...BASE_FIELDS, ...TYPE_FIELDS[type]]);
        const event = await MODELS[type].create({ ...data, calendar, creator: req.user.id });   // e.g. Task.create -> saved with type: 'task'
        await event.populate('creator', 'login fullName');
        const [result] = await addColors([event]);
        const invites = await notifyNewInvitees(event, [], req.user.id);
        res.status(201).json(invites ? { ...result, invites } : result);
    }
    catch (err) { next(err); }
}


async function getEvent(req, res, next) {   // req.event and req.membership come from requireEventAccess
    try {
        const [result] = await addColors([req.event]);
        res.json({ ...result, canEdit: canEdit(req.event, req.membership, req.user.id) });
    }
    catch (err) { next(err); }
}


async function updateEvent(req, res, next) {   // type and calendar can't be changed
    try {
        if (!canEdit(req.event, req.membership, req.user.id)) {
            return res.status(403).json({ error: 'You can edit only your own events.' });
        }
        const oldInvitees = req.event.invitees ? [...req.event.invitees] : [];
        const data = pick(req.body, [...BASE_FIELDS, ...TYPE_FIELDS[req.event.type]]);
        const newStart = new Date(data.start);
        if (data.start !== undefined && data.end === undefined && !isNaN(newStart)) {   // only start sent = move, keep the duration
            data.end = new Date(newStart.getTime() + (req.event.end - req.event.start));
        }
        req.event.set(data);
        await req.event.save();   // runs schema validators and the pre validate hook again
        const [result] = await addColors([req.event]);
        const invites = await notifyNewInvitees(req.event, oldInvitees, req.user.id);
        res.json(invites ? { ...result, invites } : result);
    }
    catch (err) { next(err); }
}


async function deleteEvent(req, res, next) {
    try {
        if (!canEdit(req.event, req.membership, req.user.id)) {
            return res.status(403).json({ error: 'You can delete only your own events.' });
        }
        await req.event.deleteOne();
        res.status(204).send();
    }
    catch (err) { next(err); }
}


export { getEvents, createEvent, getEvent, updateEvent, deleteEvent };