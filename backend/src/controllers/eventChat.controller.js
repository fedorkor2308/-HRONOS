import Event from '../models/event.model.js';
import EventMessage from '../models/eventMessage.model.js';
import CalendarMember from '../models/calendarMember.model.js';


const MESSAGE_LIMIT = 100;


function formatMessage(msg, userId, isCalendarOwner) {
    const senderId = String(msg.sender?._id || msg.sender);
    return {
        ...msg.toJSON(),
        canDelete: senderId === String(userId) || isCalendarOwner,
    };
}


async function loadMessages(eventId, userId, isCalendarOwner) {
    const list = await EventMessage.find({ event: eventId })
        .populate('sender', 'login fullName')
        .sort({ createdAt: -1 })
        .limit(MESSAGE_LIMIT);
    return list.reverse().map((m) => formatMessage(m, userId, isCalendarOwner));
}


async function createMessage(eventId, userId, text, isCalendarOwner, res) {
    if (typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Message text is required.' });
    }
    const msg = await EventMessage.create({ event: eventId, sender: userId, text: text.trim() });
    await msg.populate('sender', 'login fullName');
    res.status(201).json(formatMessage(msg, userId, isCalendarOwner));
}


function chatEventId(event) {
    return event.sourceEvent || event._id;
}


function canModerateChat(event, membership) {
    return !event.sourceEvent && membership.role === 'owner';
}


async function getEventMessages(req, res, next) {
    try {
        const isOwner = canModerateChat(req.event, req.membership);
        const messages = await loadMessages(chatEventId(req.event), req.user.id, isOwner);
        res.json(messages);
    }
    catch (err) { next(err); }
}


async function createEventMessage(req, res, next) {
    try {
        const isOwner = canModerateChat(req.event, req.membership);
        await createMessage(chatEventId(req.event), req.user.id, req.body?.text, isOwner, res);
    }
    catch (err) { next(err); }
}


async function deleteEventMessage(req, res, next) {
    try {
        const msg = await EventMessage.findOne({ _id: req.params.messageId, event: chatEventId(req.event) });
        if (!msg) return res.status(404).json({ error: 'Message not found.' });
        const isAuthor = String(msg.sender) === String(req.user.id);
        const isOwner = canModerateChat(req.event, req.membership);
        if (!isAuthor && !isOwner) {
            return res.status(403).json({ error: 'You can delete only your own messages.' });
        }
        await msg.deleteOne();
        res.status(204).send();
    }
    catch (err) { next(err); }
}


async function findSharedEvent(token, res) {
    if (typeof token !== 'string' || !token.trim()) {
        res.status(404).json({ error: 'Shared event not found.' });
        return null;
    }
    const event = await Event.findOne({ shareToken: token });
    if (!event) {
        res.status(404).json({ error: 'Shared event not found.' });
        return null;
    }
    return event;
}


async function isOwnerOfRootEvent(event, userId) {
    const root = event.sourceEvent ? await Event.findById(event.sourceEvent, 'calendar') : event;
    if (!root) return false;
    const membership = await CalendarMember.findOne({ calendar: root.calendar, user: userId }, 'role');
    return membership?.role === 'owner';
}


async function getSharedEventMessages(req, res, next) {
    try {
        const event = await findSharedEvent(req.params.token, res);
        if (!event) return;
        const isOwner = await isOwnerOfRootEvent(event, req.user.id);
        const messages = await loadMessages(chatEventId(event), req.user.id, isOwner);
        res.json(messages);
    }
    catch (err) { next(err); }
}


async function createSharedEventMessage(req, res, next) {
    try {
        const event = await findSharedEvent(req.params.token, res);
        if (!event) return;
        const isOwner = await isOwnerOfRootEvent(event, req.user.id);
        await createMessage(chatEventId(event), req.user.id, req.body?.text, isOwner, res);
    }
    catch (err) { next(err); }
}


async function deleteSharedEventMessage(req, res, next) {
    try {
        const event = await findSharedEvent(req.params.token, res);
        if (!event) return;
        const msg = await EventMessage.findOne({ _id: req.params.messageId, event: chatEventId(event) });
        if (!msg) return res.status(404).json({ error: 'Message not found.' });
        const isAuthor = String(msg.sender) === String(req.user.id);
        const isOwner = await isOwnerOfRootEvent(event, req.user.id);
        if (!isAuthor && !isOwner) {
            return res.status(403).json({ error: 'You can delete only your own messages.' });
        }
        await msg.deleteOne();
        res.status(204).send();
    }
    catch (err) { next(err); }
}


export {
    getEventMessages, createEventMessage, deleteEventMessage,
    getSharedEventMessages, createSharedEventMessage, deleteSharedEventMessage,
};
