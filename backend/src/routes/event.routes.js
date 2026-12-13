import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireEventAccess } from '../middlewares/event.middleware.js';
import {
    getEvents, getMyTasks, getEventTags, createEvent, getEvent, updateEvent, deleteEvent,
    shareEvent, unshareEvent, emailSharedEvent, getSharedEvent, copySharedEvent,
} from '../controllers/event.controller.js';
import {
    getEventMessages, createEventMessage, deleteEventMessage,
    getSharedEventMessages, createSharedEventMessage, deleteSharedEventMessage,
} from '../controllers/eventChat.controller.js';


const router = Router();


router.get('/shared/:token', getSharedEvent);


router.use(authenticate);


router.post('/shared/:token/copy', copySharedEvent);


router.get('/shared/:token/messages', getSharedEventMessages);


router.post('/shared/:token/messages', createSharedEventMessage);


router.delete('/shared/:token/messages/:messageId', deleteSharedEventMessage);


router.get('/', getEvents);


router.get('/tasks', getMyTasks);


router.get('/tags', getEventTags);


router.post('/', createEvent);


router.get('/:id', requireEventAccess, getEvent);


router.patch('/:id', requireEventAccess, updateEvent);


router.delete('/:id', requireEventAccess, deleteEvent);


router.post('/:id/share', requireEventAccess, shareEvent);


router.delete('/:id/share', requireEventAccess, unshareEvent);


router.post('/:id/share/email', requireEventAccess, emailSharedEvent);


router.get('/:id/messages', requireEventAccess, getEventMessages);


router.post('/:id/messages', requireEventAccess, createEventMessage);


router.delete('/:id/messages/:messageId', requireEventAccess, deleteEventMessage);


export default router;