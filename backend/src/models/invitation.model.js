import mongoose from 'mongoose';


const INVITE_DAYS = 7;


// invite to join a calendar, sent by email
// separate from CalendarMember because the invited person may not have an account yet
const invitationSchema = new mongoose.Schema({
    email: {
        type: String,
        required: [true, 'Email is required.'],
        trim: true,
        lowercase: true,
        match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format.'],
    },
    calendar: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Calendar',
        required: true,
    },
    invitedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    token: {   // random secret in the email link
        type: String,
        required: true,
        unique: true,
    },
    status: {
        type: String,
        enum: ['pending', 'accepted', 'declined'],
        default: 'pending',
    },
    expiresAt: {
        type: Date,
        default: () => new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    },
}, { timestamps: true, versionKey: false });


// TTL index: mongo deletes the document by itself once expiresAt has passed (checked about once a minute)
invitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
invitationSchema.index({ calendar: 1, email: 1 });


const Invitation = mongoose.model('Invitation', invitationSchema);


export { INVITE_DAYS };
export default Invitation;