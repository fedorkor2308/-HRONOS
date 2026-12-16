import crypto from 'crypto';
import mongoose from 'mongoose';
import Event, { TYPES, MODELS } from '../models/event.model.js';
import EventMessage from '../models/eventMessage.model.js';
import CalendarMember from '../models/calendarMember.model.js';
import User from '../models/user.model.js';
import Calendar from '../models/calendar.model.js';
import { sendEventInvites, sendSharedEventLink } from '../services/invitation.service.js';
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
const TASK_PRIORITIES = ['low', 'medium', 'high'];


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


function normalizeTag(value) {
    if (typeof value !== 'string') return '';
    return value.trim().replace(/^#+/, '').trim().toLowerCase();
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
        const cleanTag = normalizeTag(tag);
        if (cleanTag) filter.tag = cleanTag;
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
    if (!event.shareToken) {
        const shareToken = crypto.randomBytes(32).toString('hex');
        await Event.updateOne({ _id: event._id }, { $set: { shareToken } });
        event.shareToken = shareToken;
    }
    const [inviter, calendar] = await Promise.all([
        User.findById(userId, 'login timezone'),
        Calendar.findById(event.calendar, 'name'),
    ]);
    return sendEventInvites(event, added, inviter, calendar.name, event.shareToken);
}


async function createEvent(req, res, next) {
    try {
        const { type, calendar } = req.body;
        if (!TYPES.includes(type)) return res.status(400).json({ error: `Type must be one of: ${TYPES.join(', ')}.` });
        if (!mongoose.isValidObjectId(calendar)) return res.status(400).json({ error: 'Calendar is required.' });
        const membership = await CalendarMember.findOne({ calendar, user: req.user.id });
        if (!membership) return res.status(403).json({ error: 'You are not a member of this calendar.' });

        const data = pick(req.body, [...BASE_FIELDS, ...TYPE_FIELDS[type]]);
        if (data.notifyBefore === undefined && !data.remindAt) {
            const creator = await User.findById(req.user.id, 'emailNotifications defaultNotifyBefore');
            if (creator?.emailNotifications !== false && creator?.defaultNotifyBefore !== null && creator?.defaultNotifyBefore !== undefined) {
                data.notifyBefore = creator.defaultNotifyBefore;
            }
        }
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
        const editable = canEdit(req.event, req.membership, req.user.id);
        const [result] = await addColors([req.event]);
        const [memberCount, hasCopies] = await Promise.all([
            CalendarMember.countDocuments({ calendar: req.event.calendar }),
            Event.exists({ sourceEvent: req.event._id }),
        ]);
        const isShared = memberCount > 1
            || Boolean(req.event.shareToken)
            || Boolean(req.event.invitees?.length)
            || Boolean(req.event.sourceEvent)
            || Boolean(hasCopies);
        if (!editable) delete result.shareToken;
        res.json({ ...result, canEdit: editable, isShared });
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
        await EventMessage.deleteMany({ event: req.event._id });
        await req.event.deleteOne();
        res.status(204).send();
    }
    catch (err) { next(err); }
}


async function shareEvent(req, res, next) {
    try {
        if (!canEdit(req.event, req.membership, req.user.id)) {
            return res.status(403).json({ error: 'You can share only your own events.' });
        }
        if (!req.event.shareToken) {
            const shareToken = crypto.randomBytes(32).toString('hex');
            await Event.updateOne({ _id: req.event._id }, { $set: { shareToken } });
            req.event.shareToken = shareToken;
        }
        res.json({ shareToken: req.event.shareToken });
    }
    catch (err) { next(err); }
}


async function unshareEvent(req, res, next) {
    try {
        if (!canEdit(req.event, req.membership, req.user.id)) {
            return res.status(403).json({ error: 'You can share only your own events.' });
        }
        await Event.updateOne({ _id: req.event._id }, { $unset: { shareToken: 1 } });
        res.status(204).send();
    }
    catch (err) { next(err); }
}


async function emailSharedEvent(req, res, next) {
    try {
        if (!canEdit(req.event, req.membership, req.user.id)) {
            return res.status(403).json({ error: 'You can share only your own events.' });
        }
        const { email } = req.body;
        if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({ error: 'Valid email is required.' });
        }
        if (!req.event.shareToken) {
            const shareToken = crypto.randomBytes(32).toString('hex');
            await Event.updateOne({ _id: req.event._id }, { $set: { shareToken } });
            req.event.shareToken = shareToken;
        }
        const sender = await User.findById(req.user.id, 'login timezone');
        const mail = await sendSharedEventLink(req.event, email.trim().toLowerCase(), sender, req.event.shareToken);
        res.json({ shareToken: req.event.shareToken, emailSent: mail.sent });
    }
    catch (err) { next(err); }
}


async function getSharedEvent(req, res, next) {
    try {
        const { token } = req.params;
        if (typeof token !== 'string' || !token.trim()) {
            return res.status(404).json({ error: 'Shared event not found.' });
        }
        const event = await Event.findOne({ shareToken: token }).populate('creator', 'login fullName');
        if (!event) return res.status(404).json({ error: 'Shared event not found.' });
        const calendar = await Calendar.findById(event.calendar, 'name color');
        if (!calendar) return res.status(404).json({ error: 'Shared event not found.' });
        const [colored] = await addColors([event]);
        res.json({
            _id: colored._id,
            type: colored.type,
            title: colored.title,
            description: colored.description,
            start: colored.start,
            end: colored.end,
            allDay: colored.allDay,
            tag: colored.tag,
            location: colored.location,
            priority: colored.priority,
            done: colored.done,
            color: colored.color,
            creator: colored.creator,
            calendar: { name: calendar.name, color: calendar.color },
        });
    }
    catch (err) { next(err); }
}


async function copySharedEvent(req, res, next) {
    try {
        const { token } = req.params;
        if (typeof token !== 'string' || !token.trim()) {
            return res.status(404).json({ error: 'Shared event not found.' });
        }
        const source = await Event.findOne({ shareToken: token });
        if (!source) return res.status(404).json({ error: 'Shared event not found.' });

        let calendarId;
        if (req.body?.calendar !== undefined) {
            if (!mongoose.isValidObjectId(req.body.calendar)) {
                return res.status(400).json({ error: 'Invalid calendar id.' });
            }
            const membership = await CalendarMember.findOne({ calendar: req.body.calendar, user: req.user.id });
            if (!membership) return res.status(403).json({ error: 'You are not a member of this calendar.' });
            calendarId = req.body.calendar;
        }
        else {
            const mainCal = await Calendar.findOne({ owner: req.user.id, isMain: true });
            if (!mainCal) return res.status(400).json({ error: 'Calendar is required.' });
            calendarId = mainCal._id;
        }

        const copyData = {
            title: source.title,
            description: source.description,
            start: source.start,
            end: source.end,
            allDay: source.allDay,
            tag: source.tag,
            calendar: calendarId,
            creator: req.user.id,
            sourceEvent: source.sourceEvent || source._id,
        };
        if (source.type === 'arrangement' && source.location) copyData.location = source.location;
        if (source.type === 'task') {
            copyData.priority = source.priority;
            copyData.done = false;
        }

        const created = await MODELS[source.type].create(copyData);
        await created.populate('creator', 'login fullName');
        const [result] = await addColors([created]);
        res.status(201).json(result);
    }
    catch (err) { next(err); }
}


async function getMyTasks(req, res, next) {
    try {
        const { status, priority, calendar, tag, mine } = req.query;
        const memberships = await CalendarMember.find({ user: req.user.id });
        const membershipByCal = new Map(memberships.map(m => [String(m.calendar), m]));

        let allowedIds = memberships.map(m => m.calendar);
        if (calendar !== undefined && calendar !== '') {
            if (!mongoose.isValidObjectId(calendar)) {
                return res.status(400).json({ error: 'Invalid calendar id.' });
            }
            if (!membershipByCal.has(String(calendar))) {
                return res.status(403).json({ error: 'You are not a member of this calendar.' });
            }
            allowedIds = [calendar];
        }

        const filter = { type: 'task', calendar: { $in: allowedIds } };
        if (status === 'todo') filter.done = false;
        else if (status === 'done') filter.done = true;
        else if (status !== undefined && status !== '' && status !== 'all') {
            return res.status(400).json({ error: 'status must be all, todo or done.' });
        }

        if (priority !== undefined && priority !== '') {
            if (!TASK_PRIORITIES.includes(priority)) {
                return res.status(400).json({ error: `priority must be one of: ${TASK_PRIORITIES.join(', ')}.` });
            }
            filter.priority = priority;
        }

        const cleanTag = normalizeTag(tag);
        if (cleanTag) {
            filter.tag = cleanTag;
        }
        if (mine === 'true') {
            filter.creator = req.user.id;
        }

        const tasks = await Event.find(filter)
            .populate('creator', 'login fullName')
            .populate('calendar', 'name color')
            .sort({ done: 1, start: 1 });
        const colored = await addColors(tasks);
        const result = colored.map((t, i) => {
            const calId = String(tasks[i].calendar._id || tasks[i].calendar);
            const membership = membershipByCal.get(calId);
            return {
                ...t,
                calendar: calId,
                calendarName: tasks[i].calendar?.name || '',
                canEdit: canEdit(tasks[i], membership, req.user.id),
            };
        });
        res.json(result);
    }
    catch (err) { next(err); }
}


async function getEventTags(req, res, next) {
    try {
        const memberships = await CalendarMember.find({ user: req.user.id }, 'calendar');
        const calendarIds = memberships.map(m => m.calendar);
        const tags = await Event.distinct('tag', {
            calendar: { $in: calendarIds },
            tag: { $nin: [null, ''] },
        });
        res.json(tags.filter(Boolean).sort((a, b) => a.localeCompare(b)));
    }
    catch (err) { next(err); }
}


export {
    getEvents, getMyTasks, getEventTags, createEvent, getEvent, updateEvent, deleteEvent,
    shareEvent, unshareEvent, emailSharedEvent, getSharedEvent, copySharedEvent,
};