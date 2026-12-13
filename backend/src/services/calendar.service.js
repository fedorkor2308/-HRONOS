import Calendar from '../models/calendar.model.js';
import CalendarMember from '../models/calendarMember.model.js';
import Event from '../models/event.model.js';
import EventMessage from '../models/eventMessage.model.js';
import Invitation from '../models/invitation.model.js';


// creates a calendar + the owner's member row (owner is also a member, so "my calendars" is one query)
// used on register (isMain: true) and for extra calendars
async function createCalendar(ownerId, { name, description, color, isMain = false }) {
    const calendar = await Calendar.create({ name, description, color, isMain, owner: ownerId });
    try {
        await CalendarMember.create({ calendar: calendar._id, user: ownerId, role: 'owner' });
    }
    catch (err) {
        await Calendar.deleteOne({ _id: calendar._id });   // no transactions without a replica set -> undo by hand
        throw err;
    }
    return calendar;
}


async function createMainCalendar(userId) {
    return createCalendar(userId, { name: 'My calendar', isMain: true });
}


// what the frontend gets: calendar fields + this user's role and settings
// color = member's own color if set, otherwise the calendar color
function toCalendarView(calendar, membership) {
    return {
        ...calendar.toJSON(),
        calendarColor: calendar.color,
        color: membership.color || calendar.color,
        role: membership.role,
        hidden: membership.hidden,
        isMyMain: calendar.isMain && membership.role === 'owner',   // someone else's main calendar shared with me is not MY main
    };
}


async function findUserCalendars(userId) {
    const memberships = await CalendarMember.find({ user: userId })
        .populate({ path: 'calendar', populate: { path: 'owner', select: 'login' } });   // populate = replace id with the doc (like a JOIN), nested for the owner's login
    return memberships
        .filter(m => m.calendar)   // skip rows whose calendar was deleted
        .map(m => toCalendarView(m.calendar, m))
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}


function rank(c) {   // order in the sidebar: my main calendar, my other calendars, calendars shared with me
    if (c.isMyMain) return 0;
    return c.role === 'owner' ? 1 : 2;
}


async function deleteCalendar(calendarId) {
    const eventIds = await Event.find({ calendar: calendarId }).distinct('_id');
    if (eventIds.length) await EventMessage.deleteMany({ event: { $in: eventIds } });
    await Event.deleteMany({ calendar: calendarId });
    await CalendarMember.deleteMany({ calendar: calendarId });
    await Invitation.deleteMany({ calendar: calendarId });
    await Calendar.deleteOne({ _id: calendarId });
}


export { createCalendar, createMainCalendar, toCalendarView, findUserCalendars, deleteCalendar };