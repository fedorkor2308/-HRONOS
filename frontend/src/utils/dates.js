import dayjs from 'dayjs';
import 'dayjs/locale/uk';


// ---------- all-day events ----------
// stored at UTC midnight (decisions.md, 5), so we only take the date part of the ISO string
// no timezone math -> 25 Dec stays 25 Dec for a user in Kyiv and in New York


export function allDayDate(iso) {   // '2026-12-25T00:00:00.000Z' -> '2026-12-25'
    return iso.slice(0, 10);
}


export function allDayIso(dateStr) {   // '2026-12-25' -> '2026-12-25T00:00:00.000Z' (what the backend stores)
    return `${dateStr}T00:00:00.000Z`;
}


export function addDays(dateStr, n) {   // works on 'YYYY-MM-DD' strings
    return dayjs(dateStr).add(n, 'day').format('YYYY-MM-DD');
}


// ---------- timed events ----------
// <input type="datetime-local"> wants 'YYYY-MM-DDTHH:mm' in LOCAL time, the backend wants ISO in UTC


export function toLocalInput(date) {   // Date or ISO -> '2026-12-10T14:00' (local)
    return dayjs(date).format('YYYY-MM-DDTHH:mm');
}


export function fromLocalInput(value) {   // '2026-12-10T14:00' (local) -> '2026-12-10T12:00:00.000Z'
    return dayjs(value).toISOString();   // dayjs reads strings without "Z" as local time
}


export function localDate(date) {   // Date -> '2026-12-10' in local time (fullcalendar gives local midnight for all-day cells)
    return dayjs(date).format('YYYY-MM-DD');
}


// ---------- display ----------


// "Thu, 25 Dec 2026 (all day)" / "Wed, 10 Dec 2026, 14:00 - 15:30" / "Wed, 10 Dec, 23:00 - Thu, 11 Dec, 01:00"
export function formatEventTime(event, lang = 'en') {
    const allDayLabel = lang === 'uk' ? 'весь день' : 'all day';
    if (event.allDay) {
        const first = allDayDate(event.start);
        const last = addDays(allDayDate(event.end), -1);   // end is exclusive in the db, the user thinks inclusive
        if (last <= first) return `${dayjs(first).locale(lang).format('ddd, D MMM YYYY')} (${allDayLabel})`;
        return `${dayjs(first).locale(lang).format('ddd, D MMM')} - ${dayjs(last).locale(lang).format('ddd, D MMM YYYY')} (${allDayLabel})`;
    }
    const start = dayjs(event.start).locale(lang);
    const end = dayjs(event.end).locale(lang);
    if (!event.end || end.isSame(start)) return start.format('ddd, D MMM YYYY, HH:mm');   // reminder = one moment
    if (start.isSame(end, 'day')) return `${start.format('ddd, D MMM YYYY, HH:mm')} - ${end.format('HH:mm')}`;
    return `${start.format('ddd, D MMM, HH:mm')} - ${end.format('ddd, D MMM YYYY, HH:mm')}`;
}