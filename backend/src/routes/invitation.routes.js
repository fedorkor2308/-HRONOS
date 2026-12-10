import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { getInvitation, acceptInvitation, declineInvitation } from '../controllers/invitation.controller.js';


const router = Router();


router.get('/:token', getInvitation);   // public, so the page can show "Anna invited you to Study" before login


router.post('/:token/accept', authenticate, acceptInvitation);


router.post('/:token/decline', authenticate, declineInvitation);


export default router;