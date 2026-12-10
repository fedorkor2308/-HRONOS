import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireCalendarRole } from '../middlewares/calendar.middleware.js';
import {
    getMyCalendars, createNewCalendar, getCalendar, updateCalendar,
    removeCalendar, updateMySettings, getMembers, removeMember,
} from '../controllers/calendar.controller.js';
import { inviteToCalendar, getCalendarInvitations } from '../controllers/invitation.controller.js';


const router = Router();


router.use(authenticate);   // every calendar route needs login


router.get('/', getMyCalendars);


router.post('/', createNewCalendar);


router.get('/:id', requireCalendarRole('member'), getCalendar);


router.patch('/:id', requireCalendarRole('owner'), updateCalendar);


router.delete('/:id', requireCalendarRole('owner'), removeCalendar);


router.patch('/:id/me', requireCalendarRole('member'), updateMySettings);


router.get('/:id/members', requireCalendarRole('member'), getMembers);


router.delete('/:id/members/:userId', requireCalendarRole('member'), removeMember);


router.post('/:id/invitations', requireCalendarRole('owner'), inviteToCalendar);


router.get('/:id/invitations', requireCalendarRole('owner'), getCalendarInvitations);


export default router;