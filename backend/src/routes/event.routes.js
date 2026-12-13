import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireEventAccess } from '../middlewares/event.middleware.js';
import {
    getEvents, getMyTasks, createEvent, getEvent, updateEvent, deleteEvent,
    shareEvent, unshareEvent, emailSharedEvent, getSharedEvent, copySharedEvent,
} from '../controllers/event.controller.js';


const router = Router();


router.get('/shared/:token', getSharedEvent);


router.use(authenticate);


router.post('/shared/:token/copy', copySharedEvent);


router.get('/', getEvents);


router.get('/tasks', getMyTasks);


router.post('/', createEvent);


router.get('/:id', requireEventAccess, getEvent);


router.patch('/:id', requireEventAccess, updateEvent);


router.delete('/:id', requireEventAccess, deleteEvent);


router.post('/:id/share', requireEventAccess, shareEvent);


router.delete('/:id/share', requireEventAccess, unshareEvent);


router.post('/:id/share/email', requireEventAccess, emailSharedEvent);


export default router;