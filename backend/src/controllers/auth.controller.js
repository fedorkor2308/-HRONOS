import User from '../models/user.model.js';
import { signToken } from '../utils/token.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { createMainCalendar } from '../services/calendar.service.js';


async function register(req, res, next) {
    try {
        const { login, email, password, password_confirmation, fullName, country, timezone } = req.body;
        if (!login || !email || !password || !password_confirmation) {
            return res.status(400).json({ error: 'Login, email, password and confirmation are required.' });
        }
        if ([login, email, password, password_confirmation].some(v => typeof v !== 'string')) {   // blocks {"login": {"$ne": ""}} tricks and numbers
            return res.status(400).json({ error: 'Fields must be text.' });
        }
        if (password !== password_confirmation) {
            return res.status(400).json({ error: 'Passwords do not match.' });
        }
        if (password.length < 8 || password.length > 20) {
            return res.status(400).json({ error: 'Password must be between 8 and 20 characters long.' });
        }
        if (await User.exists({ email: email.toLowerCase().trim() })) {
            return res.status(409).json({ error: 'Email already exists.' });
        }
        if (await User.exists({ login: login.trim() })) {
            return res.status(409).json({ error: 'Login already exists.' });
        }
        // format checks (email, login chars, country, timezone) are in the schema -> ValidationError -> 400 in app.js
        const user = await User.create({
            login, email, fullName, country, timezone,
            password: await hashPassword(password),
        });
        try {
            await createMainCalendar(user._id);
        }
        catch (err) {
            await User.deleteOne({ _id: user._id });   // user without main calendar is broken -> undo
            throw err;
        }
        const token = signToken({ id: user._id });   // logged in right away, no email confirmation
        res.status(201).json({ token, user: await User.findById(user._id) });   // re-read so password is not sent
    }
    catch (err) { next(err); }
}


async function login(req, res, next) {
    try {
        const { identifier, password } = req.body;   // identifier = login or email
        if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password) {
            return res.status(400).json({ error: 'Login/email and password are required.' });
        }
        const value = identifier.trim();
        const user = await User.findOne({ $or: [{ email: value.toLowerCase() }, { login: value }] }).select('+password');
        if (!user || !await comparePassword(password, user.password)) {
            return res.status(401).json({ error: 'Invalid credentials.' });   // same text for both, don't reveal which one is wrong
        }
        const token = signToken({ id: user._id });
        user.password = undefined;
        res.json({ token, user });
    }
    catch (err) { next(err); }
}


async function logout(req, res) {   // token lives in localStorage, the frontend just deletes it
    res.json({ message: 'Logged out.' });
}


async function me(req, res, next) {
    try {
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });   // e.g. account deleted, token still valid
        res.json({ user });
    }
    catch (err) { next(err); }
}


export { register, login, logout, me };