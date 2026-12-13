import mongoose from 'mongoose';


const eventMessageSchema = new mongoose.Schema({
    event: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Event',
        required: true,
    },
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    text: {
        type: String,
        required: [true, 'Message text is required.'],
        trim: true,
        minlength: [1, 'Message cannot be empty.'],
        maxlength: [1000, 'Message must be at most 1000 characters.'],
    },
}, {
    timestamps: true,
    versionKey: false,
});


eventMessageSchema.index({ event: 1, createdAt: 1 });


const EventMessage = mongoose.model('EventMessage', eventMessageSchema);


export default EventMessage;
