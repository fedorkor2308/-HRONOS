import mongoose from 'mongoose';


const calendarSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Name is required.'],
        trim: true,
        maxlength: [50, 'Name must be at most 50 characters.'],
    },
    description: {
        type: String,
        trim: true,
        maxlength: [300, 'Description must be at most 300 characters.'],
    },
    color: {   // default color of events, members can override it with their own
        type: String,
        default: '#4f6bed',
        match: [/^#[0-9a-fA-F]{6}$/, 'Color must look like #1a2b3c.'],
    },
    isMain: {   // main calendar: created on register, cannot be deleted or hidden
        type: Boolean,
        default: false,
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,   // reference = stores the _id of a user (like a foreign key)
        ref: 'User',   // lets .populate('owner') replace the id with the user document
        required: true,
    },
}, { timestamps: true, versionKey: false });


// partial unique index: unique owner, but only among main calendars -> max one main calendar per user
calendarSchema.index({ owner: 1 }, { unique: true, partialFilterExpression: { isMain: true } });


const Calendar = mongoose.model('Calendar', calendarSchema);


export default Calendar;