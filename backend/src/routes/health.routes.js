import { Router } from 'express';
import mongoose from 'mongoose';


const router = Router();


router.get('/', (req, res) => {
    const db = mongoose.connection.readyState;   // 0 disconnected, 1 connected, 2 connecting, 3 disconnecting
    if (db !== 1) return res.status(503).json({ status: 'degraded', db });
    res.json({ status: 'ok', db, uptime: process.uptime() });
});


export default router;