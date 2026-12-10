import HolidayYear from '../models/holidayYear.model.js';


const API_URL = process.env.HOLIDAYS_API_URL || 'https://date.nager.at/api/v3';   // free, no api key
const CACHE_DAYS = 30;   // refetch after a month, in case the country changed its holidays
const TIMEOUT_MS = 5000;
const HOLIDAY_COLOR = '#d93025';
const HOLIDAYS_ID = 'holidays';   // id of the virtual calendar (not stored in mongo)
const DAY_MS = 24 * 60 * 60 * 1000;


// asks the external api, returns [{ date, name, localName }]
// unknown country -> 404 -> [] (cached too, so we don't ask again every time)
async function fetchFromApi(country, year) {
    const res = await fetch(`${API_URL}/PublicHolidays/${year}/${country}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 404) return [];
    if (!res.ok) throw new Error(`Holidays API answered ${res.status}`);
    const data = await res.json();
    return data.map(h => ({ date: new Date(`${h.date}T00:00:00Z`), name: h.name, localName: h.localName }));
}


// cache first, api only when missing or old
// if the api is down: use the old cache if there is one, otherwise no holidays (the calendar must still work)
async function getYear(country, year) {
    const cached = await HolidayYear.findOne({ country, year });
    const fresh = cached && Date.now() - cached.fetchedAt < CACHE_DAYS * DAY_MS;
    if (fresh) return cached.holidays;
    try {
        const holidays = await fetchFromApi(country, year);
        await HolidayYear.updateOne(   // upsert = update if exists, insert if not
            { country, year },
            { $set: { holidays, fetchedAt: new Date() } },
            { upsert: true },
        );
        return holidays;
    }
    catch (err) {
        console.error(`Holidays for ${country} ${year} not loaded:`, err.message);
        return cached ? cached.holidays : [];
    }
}


// holidays between from and to, in the same shape as events so the frontend can show them the same way
async function getHolidayEvents(country, from, to) {
    const years = [];
    for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) years.push(y);
    const perYear = await Promise.all(years.map(y => getYear(country, y)));   // range can cross new year
    return perYear.flat()
        .filter(h => h.date < to && h.date.getTime() + DAY_MS > from.getTime())
        .map(h => ({
            _id: `${HOLIDAYS_ID}-${country}-${h.date.toISOString().slice(0, 10)}`,
            type: 'holiday',
            title: h.localName || h.name,
            description: h.name,
            start: h.date,
            end: new Date(h.date.getTime() + DAY_MS),
            allDay: true,
            calendar: HOLIDAYS_ID,
            color: HOLIDAY_COLOR,
            readOnly: true,
        }));
}


// the virtual calendar entry for GET /api/calendars
function holidayCalendar(country) {
    return {
        _id: HOLIDAYS_ID,
        name: `Holidays (${country})`,
        color: HOLIDAY_COLOR,
        isMain: false,
        role: 'viewer',
        readOnly: true,
        virtual: true,
    };
}


export { HOLIDAYS_ID, getHolidayEvents, holidayCalendar };