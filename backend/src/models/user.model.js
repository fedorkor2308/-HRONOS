import mongoose from 'mongoose';


const userSchema = new mongoose.Schema({
    login: {
        type: String,
        required: [true, 'Login is required.'],
        unique: true,   // creates a unique index in mongo (like UNIQUE in mysql)
        trim: true,
        minlength: [3, 'Login must be at least 3 characters.'],
        maxlength: [30, 'Login must be at most 30 characters.'],
        match: [/^[a-zA-Z0-9_]+$/, 'Login can contain only letters, numbers and _.'],
    },
    email: {
        type: String,
        required: [true, 'Email is required.'],
        unique: true,
        trim: true,
        lowercase: true,   // Ira@Mail.com and ira@mail.com are the same user
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format.'],
    },
    password: {
        type: String,
        required: true,
        select: false,   // never returned by find() unless asked with .select('+password')
    },
    fullName: {
        type: String,
        trim: true,
        maxlength: [60, 'Full name must be at most 60 characters.'],
    },
    country: {   // for the holidays calendar, ISO code like UA
        type: String,
        uppercase: true,
        default: 'UA',
        match: [/^[A-Z]{2}$/, 'Country must be a 2-letter code.'],
    },
    timezone: {   // e.g. Europe/Kyiv, needed later for reminders
        type: String,
        default: 'Europe/Kyiv',
        validate: {
            validator: isValidTimezone,
            message: 'Unknown timezone.',
        },
    },
    isVerified: {
        type: Boolean,
        default: false,
    },
    verificationToken: {
        type: String,
        select: false,
    },
    verificationTokenExpires: {
        type: Date,
        select: false,
    },
    emailNotifications: {
        type: Boolean,
        default: true,
    },
    defaultNotifyBefore: {
        type: Number,
        default: null,
        min: [0, 'Reminder time cannot be negative.'],
        max: [7 * 24 * 60, 'Reminder can be at most 7 days before.'],
    },
}, { timestamps: true });   // adds createdAt and updatedAt automatically


function isValidTimezone(tz) {   // Intl throws on unknown zone names
    try {
        Intl.DateTimeFormat('en', { timeZone: tz });
        return true;
    }
    catch { return false; }
}


userSchema.set('toJSON', {   // what res.json(user) sends: no __v (mongoose version key)
    versionKey: false,
});


const User = mongoose.model('User', userSchema);   // collection name becomes "users"


export default User;