import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireEventAccess } from '../middlewares/event.middleware.js';
import { getEvents, createEvent, getEvent, updateEvent, deleteEvent } from '../controllers/event.controller.js';


const router = Router();


router.use(authenticate);


router.get('/', getEvents);


router.post('/', createEvent);


router.get('/:id', requireEventAccess, getEvent);


router.patch('/:id', requireEventAccess, updateEvent);


router.delete('/:id', requireEventAccess, deleteEvent);


export default router;