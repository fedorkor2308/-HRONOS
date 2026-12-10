import cors from 'cors';
import express from 'express';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import calendarRoutes from './routes/calendar.routes.js';
import eventRoutes from './routes/event.routes.js';
import invitationRoutes from './routes/invitation.routes.js';


const app = express();


app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));   // only our frontend, cookies allowed


app.use(express.json());  // parse {JSON} bodies


app.use((req, res, next) => {  // logger (print stuff to console)
    console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
    next();
});


app.use('/api/health', healthRoutes);


app.use('/api/auth', authRoutes);


app.use('/api/calendars', calendarRoutes);


app.use('/api/invitations', invitationRoutes);


app.use('/api/events', eventRoutes);


app.use((req, res) => {
    res.status(404).json({ error: 'Not found.' });
});


app.use((err, req, res, next) => {
    if (err.name === 'ValidationError') {   // mongoose schema check failed -> show the first message
        return res.status(400).json({ error: Object.values(err.errors)[0].message });
    }
    if (err.name === 'CastError') {   // e.g. /calendars/abc where abc is not a valid ObjectId
        return res.status(400).json({ error: `Invalid ${err.path}.` });
    }
    if (err.code === 11000) {   // unique index hit (two requests at the same time slipped past the exists() check)
        return res.status(409).json({ error: `${Object.keys(err.keyValue)[0]} already exists.` });
    }
    if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });   // e.g. 400 broken json
    console.error(err);
    res.status(500).json({ error: 'Internal server error.' });
});


export default app;