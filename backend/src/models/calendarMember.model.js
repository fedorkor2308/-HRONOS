import mongoose from 'mongoose';


const ROLES = ['owner', 'member'];


const calendarMemberSchema = new mongoose.Schema({   // join table between users and calendars
    calendar: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Calendar',
        required: true,
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    role: {
        type: String,
        enum: ROLES,   // any other value fails validation
        default: 'member',
    },
    color: {   // this member's event color, null = use the calendar color
        type: String,
        default: null,
        match: [/^#[0-9a-fA-F]{6}$/, 'Color must look like #1a2b3c.'],
    },
    hidden: {   // hidden only for this member, others still see the calendar
        type: Boolean,
        default: false,
    },
}, { timestamps: true, versionKey: false });


calendarMemberSchema.index({ calendar: 1, user: 1 }, { unique: true });   // same user can't join twice
calendarMemberSchema.index({ user: 1 });   // fast "all my calendars"


const CalendarMember = mongoose.model('CalendarMember', calendarMemberSchema);


export { ROLES };
export default CalendarMember;