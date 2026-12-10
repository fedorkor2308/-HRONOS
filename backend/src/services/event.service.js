import Calendar from '../models/calendar.model.js';
import CalendarMember from '../models/calendarMember.model.js';


// event color = color the creator picked for this calendar, otherwise the calendar color (decisions.md, 6)
// loads all members of the needed calendars once, instead of one query per event
async function addColors(events) {
    const calendarIds = [...new Set(events.map(e => String(e.calendar._id || e.calendar)))];
    const [calendars, members] = await Promise.all([   // both queries at the same time
        Calendar.find({ _id: { $in: calendarIds } }, 'color'),
        CalendarMember.find({ calendar: { $in: calendarIds } }, 'calendar user color'),
    ]);
    const calendarColor = new Map(calendars.map(c => [String(c._id), c.color]));
    const memberColor = new Map(members.map(m => [`${m.calendar}:${m.user}`, m.color]));
    return events.map(e => {
        const calId = String(e.calendar._id || e.calendar);
        const creatorId = String(e.creator._id || e.creator);
        return {
            ...e.toJSON(),
            color: memberColor.get(`${calId}:${creatorId}`) || calendarColor.get(calId),
        };
    });
}


// rule from decisions.md (3): creator can edit/delete own events, owner can edit/delete any event
function canEdit(event, membership, userId) {
    return String(event.creator._id || event.creator) === String(userId) || membership.role === 'owner';
}


// for user input in a regex: "c++ (exam)" must be searched as text, not as regex syntax
function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}


export { addColors, canEdit, escapeRegex };