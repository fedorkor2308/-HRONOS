import Event from '../models/event.model.js';
import CalendarMember from '../models/calendarMember.model.js';


// loads the event from :id and checks the user is a member of its calendar
// puts req.event and req.membership for the controller
async function requireEventAccess(req, res, next) {
    try {
        const event = await Event.findById(req.params.id).select('+shareToken').populate('creator', 'login fullName');   // returns Task/Arrangement/Reminder doc by its type
        if (!event) return res.status(404).json({ error: 'Event not found.' });
        const membership = await CalendarMember.findOne({ calendar: event.calendar, user: req.user.id });
        if (!membership) return res.status(403).json({ error: 'You are not a member of this calendar.' });
        req.event = event;
        req.membership = membership;
        next();
    }
    catch (err) { next(err); }
}


export { requireEventAccess };