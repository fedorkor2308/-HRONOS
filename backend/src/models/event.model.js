import mongoose from 'mongoose';


const TYPES = ['arrangement', 'reminder', 'task'];
const ARRANGEMENT_DEFAULT_MINUTES = 60;   // same default as google calendar (to check, see decisions.md)
const DAY_MS = 24 * 60 * 60 * 1000;


// base schema: fields every event has, whatever the type
const eventSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'Title is required.'],
        trim: true,
        maxlength: [100, 'Title must be at most 100 characters.'],
    },
    description: {
        type: String,
        trim: true,
        maxlength: [1000, 'Description must be at most 1000 characters.'],
    },
    start: {   // always UTC in mongo, the frontend shows local time
        type: Date,
        required: [true, 'Start date is required.'],
    },
    end: Date,   // filled automatically when empty (see pre validate below)
    allDay: {   // all-day events are stored at UTC midnight and read as UTC on the frontend
        type: Boolean,
        default: false,
    },
    tag: {   // optional user label like "work" or "home", used by the category filter
        type: String,
        trim: true,
        lowercase: true,
        set: (v) => (typeof v === 'string' ? v.trim().replace(/^#+/, '').trim() : v),
        maxlength: [30, 'Tag must be at most 30 characters.'],
    },
    calendar: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Calendar',
        required: true,
    },
    creator: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    notifyBefore: {   // email reminder: minutes before start (0 = at start), null = no email
        type: Number,
        default: null,
        min: [0, 'Reminder time cannot be negative.'],
        max: [7 * 24 * 60, 'Reminder can be at most 7 days before.'],
    },
    notifyAt: Date,   // calculated in pre validate, the notification job looks for this
    notifiedAt: Date,   // set when the email was sent, so it's never sent twice
    notifyAttempts: {   // failed sends so far; the job gives up after MAX_ATTEMPTS (notification.service.js)
        type: Number,
        default: 0,
    },
    notifyRetryAt: Date,   // after a failed send: don't try again before this time
    shareToken: {
        type: String,
        select: false,
    },
    sourceEvent: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event',
    },
}, {
    timestamps: true,
    versionKey: false,
    discriminatorKey: 'type',   // mongo stores { type: 'task' } and mongoose picks the right schema from it
});


eventSchema.index({ calendar: 1, start: 1 });   // the main query: events of these calendars in this date range
eventSchema.index({ notifiedAt: 1, notifyAt: 1 });   // the notification job: "not sent yet and due"
eventSchema.index({ shareToken: 1 }, { unique: true, sparse: true });
eventSchema.index({ sourceEvent: 1 }, { sparse: true });


// runs before validation on every save(): fills end and checks the dates
// one hook in the base schema, so the rules for all 3 types are in one place
eventSchema.pre('validate', function () {
    if (!this.start || isNaN(this.start)) return;   // "required"/cast errors are reported by mongoose itself
    if (this.type === 'reminder') {
        this.end = this.start;   // a reminder is a moment, not a period
    }
    else if (!this.end) {
        if (this.allDay) this.end = new Date(this.start.getTime() + DAY_MS);   // end is exclusive: 1 day event ends next midnight
        else if (this.type === 'arrangement') this.end = new Date(this.start.getTime() + ARRANGEMENT_DEFAULT_MINUTES * 60000);
        else this.end = this.start;   // task without end = due at start
    }
    if (this.end < this.start) this.invalidate('end', 'End must be after start.');

    // email reminder time: a reminder's own remindAt wins, otherwise start minus notifyBefore
    // recalculated only when something it depends on changed (e.g. the event was moved)
    if (this.isNew || this.isModified('start') || this.isModified('notifyBefore') || this.isModified('remindAt')) {
        if (this.remindAt) this.notifyAt = this.remindAt;
        else if (this.notifyBefore !== null && this.notifyBefore !== undefined) this.notifyAt = new Date(this.start.getTime() - this.notifyBefore * 60000);
        else this.notifyAt = undefined;
        // event already started -> mark as done, no email for the past
        // reminder time passed but the event is still ahead (e.g. "meeting in 10 min, remind 15 min before") -> send right away
        this.notifiedAt = this.notifyAt && this.start <= new Date() ? new Date() : undefined;
        this.notifyAttempts = 0;   // new reminder time = fresh start for the retries
        this.notifyRetryAt = undefined;
    }
});


const Event = mongoose.model('Event', eventSchema);


// discriminators: each type adds only its own fields, all are saved in the same "events" collection
const Arrangement = Event.discriminator('arrangement', new mongoose.Schema({
    location: {
        type: String,
        trim: true,
        maxlength: [200, 'Location must be at most 200 characters.'],
    },
    invitees: [{   // emails of invited people (sending the emails comes with invitations)
        type: String,
        trim: true,
        lowercase: true,
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid invitee email.'],
    }],
}));


const Reminder = Event.discriminator('reminder', new mongoose.Schema({
    remindAt: Date,   // when to notify, used later by email notifications
}));


const Task = Event.discriminator('task', new mongoose.Schema({
    done: {
        type: Boolean,
        default: false,
    },
    priority: {
        type: String,
        enum: { values: ['low', 'medium', 'high'], message: 'Priority must be low, medium or high.' },
        default: 'medium',
    },
}));


const MODELS = { arrangement: Arrangement, reminder: Reminder, task: Task };


export { TYPES, MODELS, Arrangement, Reminder, Task };
export default Event;