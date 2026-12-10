import Calendar from '../models/calendar.model.js';
import CalendarMember from '../models/calendarMember.model.js';


// one place for calendar rights (see docs/decisions.md, decision 3)
// loads the calendar from :id and the current user's member row, puts both on req
// role = 'member' -> any member passes, role = 'owner' -> only the owner
function requireCalendarRole(role = 'member') {
    return async (req, res, next) => {
        try {
            const calendar = await Calendar.findById(req.params.id);
            if (!calendar) return res.status(404).json({ error: 'Calendar not found.' });
            const membership = await CalendarMember.findOne({ calendar: calendar._id, user: req.user.id });
            if (!membership) return res.status(403).json({ error: 'You are not a member of this calendar.' });
            if (role === 'owner' && membership.role !== 'owner') {
                return res.status(403).json({ error: 'Only the owner can do this.' });
            }
            req.calendar = calendar;
            req.membership = membership;
            next();
        }
        catch (err) { next(err); }
    };
}


export { requireCalendarRole };