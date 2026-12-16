import crypto from 'crypto';
import User from '../models/user.model.js';
import { signToken } from '../utils/token.js';
import { hashPassword, comparePassword } from '../utils/password.js';
import { trySendEmail, escapeHtml } from '../utils/email.js';
import { createMainCalendar } from '../services/calendar.service.js';


const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;


function createVerificationToken() {
    return crypto.randomBytes(32).toString('hex');
}


async function sendVerificationEmail(user, token) {
    const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const link = `${baseUrl}/verify-email/${token}`;
    return trySendEmail({
        to: user.email,
        subject: 'Confirm your email in Chronos',
        html: `<p>Hello, <b>${escapeHtml(user.login)}</b>!</p>
               <p>Please confirm your email address to activate your Chronos account:</p>
               <p><a href="${link}">Confirm email</a></p>
               <p>This link is valid for 24 hours.</p>`,
    });
}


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
        const verificationToken = createVerificationToken();
        const verificationTokenExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
        const user = await User.create({
            login,
            email,
            fullName,
            country,
            timezone,
            password: await hashPassword(password),
            isVerified: false,
            verificationToken,
            verificationTokenExpires,
        });
        try {
            await createMainCalendar(user._id);
        }
        catch (err) {
            await User.deleteOne({ _id: user._id });   // user without main calendar is broken -> undo
            throw err;
        }
        const mail = await sendVerificationEmail(user, verificationToken);
        res.status(201).json({
            message: 'Registration successful. Please check your email to confirm your account.',
            user: await User.findById(user._id),   // re-read so password is not sent
            emailSent: mail.sent,
        });
    }
    catch (err) { next(err); }
}


async function verifyEmail(req, res, next) {
    try {
        const { token } = req.params;
        if (typeof token !== 'string' || !token.trim()) {
            return res.status(400).json({ error: 'Invalid or expired verification link.' });
        }
        const user = await User.findOne({ verificationToken: token }).select('+verificationToken +verificationTokenExpires');
        if (!user) {
            return res.status(400).json({ error: 'Invalid or expired verification link.' });
        }
        if (!user.verificationTokenExpires || user.verificationTokenExpires < new Date()) {
            return res.status(410).json({ error: 'Verification link has expired. Please request a new one.' });
        }
        user.isVerified = true;
        user.verificationToken = undefined;
        user.verificationTokenExpires = undefined;
        await user.save();
        res.json({ message: 'Email confirmed! You can now log in.' });
    }
    catch (err) { next(err); }
}


async function resendVerification(req, res, next) {
    try {
        const { email } = req.body;
        if (typeof email !== 'string' || !email.trim()) {
            return res.status(400).json({ error: 'Email is required.' });
        }
        const user = await User.findOne({ email: email.toLowerCase().trim() });
        if (!user) {
            return res.status(404).json({ error: 'User with this email was not found.' });
        }
        if (user.isVerified) {
            return res.status(400).json({ error: 'Email is already confirmed.' });
        }
        const verificationToken = createVerificationToken();
        user.verificationToken = verificationToken;
        user.verificationTokenExpires = new Date(Date.now() + VERIFICATION_TTL_MS);
        await user.save();
        const mail = await sendVerificationEmail(user, verificationToken);
        res.json({
            message: 'Confirmation email sent.',
            emailSent: mail.sent,
        });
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
        if (!user.isVerified) {
            return res.status(403).json({
                error: 'Please confirm your email before logging in.',
                needsVerification: true,
                email: user.email,
            });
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


async function updateNotifications(req, res, next) {
    try {
        const { emailNotifications, defaultNotifyBefore } = req.body;
        if (emailNotifications !== undefined && typeof emailNotifications !== 'boolean') {
            return res.status(400).json({ error: 'emailNotifications must be true or false.' });
        }
        if (defaultNotifyBefore !== undefined && defaultNotifyBefore !== null) {
            if (typeof defaultNotifyBefore !== 'number' || !Number.isFinite(defaultNotifyBefore)) {
                return res.status(400).json({ error: 'defaultNotifyBefore must be a number or null.' });
            }
        }
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ error: 'User not found.' });
        if (emailNotifications !== undefined) user.emailNotifications = emailNotifications;
        if (defaultNotifyBefore !== undefined) user.defaultNotifyBefore = defaultNotifyBefore;
        await user.save();
        res.json({ user });
    }
    catch (err) { next(err); }
}


export { register, verifyEmail, resendVerification, login, logout, me, updateNotifications };