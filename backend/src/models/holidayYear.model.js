import mongoose from 'mongoose';


// cache of public holidays: one document per country + year, holidays embedded inside
// embedding fits here: ~10-20 small items, always read together, never queried one by one
const holidayYearSchema = new mongoose.Schema({
    country: { type: String, required: true, uppercase: true },
    year: { type: Number, required: true },
    holidays: [{
        _id: false,   // no own id for each array item, not needed
        date: Date,   // UTC midnight of that day
        name: String,   // english name
        localName: String,   // name in the country's language
    }],
    fetchedAt: { type: Date, default: Date.now },   // to refresh the cache after some time
}, { versionKey: false });


holidayYearSchema.index({ country: 1, year: 1 }, { unique: true });


const HolidayYear = mongoose.model('HolidayYear', holidayYearSchema);


export default HolidayYear;