import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { register, verifyEmail, resendVerification, login, logout, me, updateNotifications } from '../controllers/auth.controller.js';


const router = Router();


router.post('/register', register);


router.post('/verify-email/:token', verifyEmail);


router.post('/resend-verification', resendVerification);


router.post('/login', login);


router.post('/logout', authenticate, logout);


router.get('/me', authenticate, me);


router.patch('/me/notifications', authenticate, updateNotifications);


export default router;