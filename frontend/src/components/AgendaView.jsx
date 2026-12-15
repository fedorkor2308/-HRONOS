import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { getEvents, updateEvent } from '../api/events';
import { errorText } from '../api/client';
import { realCalendars } from '../store/calendarsSlice';
import { allDayDate, addDays } from '../utils/dates';
import { useI18n } from '../i18n/LanguageContext';


const TYPE_KEYS = { arrangement: 'type.arrangement', reminder: 'type.reminder', task: 'type.task', holiday: 'type.holiday' };
const RANGES = [
  ['day', 'calendar.day'],
  ['week', 'calendar.week'],
  ['month', 'calendar.month'],
];
const RANGE_IDS = ['day', 'week', 'month'];


function readRange() {
  try {
    const val = localStorage.getItem('agenda.range');
    return RANGE_IDS.includes(val) ? val : 'week';
  }
  catch { return 'week'; }
}


function saveRange(val) {
  try { localStorage.setItem('agenda.range', val); } catch {}
}


function getBounds(anchor, range) {
  if (range === 'day') {
    const from = anchor.startOf('day');
    return { from, to: from.add(1, 'day') };
  }
  if (range === 'month') {
    const from = anchor.startOf('month');
    return { from, to: from.add(1, 'month') };
  }
  const offset = (anchor.day() + 6) % 7;
  const from = anchor.subtract(offset, 'day').startOf('day');
  return { from, to: from.add(7, 'day') };
}


function formatHeader(from, to, range, lang) {
  const f = from.locale(lang);
  if (range === 'day') return f.format('dddd, D MMMM YYYY');
  if (range === 'month') return f.format('MMMM YYYY');
  const last = to.subtract(1, 'day').locale(lang);
  if (f.year() === last.year()) {
    return `${f.format('D MMM')} – ${last.format('D MMM YYYY')}`;
  }
  return `${f.format('D MMM YYYY')} – ${last.format('D MMM YYYY')}`;
}


function formatRowTime(event, lang, allDayText) {
  if (event.allDay) return allDayText;
  const start = dayjs(event.start).locale(lang);
  const end = dayjs(event.end).locale(lang);
  if (!event.end || end.isSame(start)) return start.format('HH:mm');
  if (start.isSame(end, 'day')) return `${start.format('HH:mm')} – ${end.format('HH:mm')}`;
  return `${start.format('HH:mm')} – ${end.format('D MMM HH:mm')}`;
}


function groupByDay(events, from, to) {
  const fromStr = from.format('YYYY-MM-DD');
  const lastStr = to.subtract(1, 'day').format('YYYY-MM-DD');
  const map = new Map();

  const addToDay = (dayKey, ev) => {
    if (!map.has(dayKey)) map.set(dayKey, []);
    map.get(dayKey).push(ev);
  };

  for (const ev of events) {
    if (ev.allDay) {
      let cur = allDayDate(ev.start);
      const endInc = ev.end ? addDays(allDayDate(ev.end), -1) : cur;
      const last = endInc < cur ? cur : endInc;
      if (cur < fromStr) cur = fromStr;
      const stop = last > lastStr ? lastStr : last;
      while (cur <= stop) {
        addToDay(cur, ev);
        cur = addDays(cur, 1);
      }
    }
    else {
      let dayKey = dayjs(ev.start).format('YYYY-MM-DD');
      if (dayKey < fromStr) dayKey = fromStr;
      if (dayKey <= lastStr) addToDay(dayKey, ev);
    }
  }

  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}


function AgendaView({
  calendars, showHolidays, types, allTypesCount, tag, userId, roleByCalendar,
  refreshKey, focusDate, onSelectEvent, onPickTag, onChanged, onError,
}) {
  const navigate = useNavigate();
  const { lang, t } = useI18n();
  const [range, setRange] = useState(readRange);
  const [anchor, setAnchor] = useState(() => (focusDate ? dayjs(focusDate).startOf('day') : dayjs().startOf('day')));
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (focusDate) setAnchor(dayjs(focusDate).startOf('day'));
  }, [focusDate]);

  useEffect(() => { saveRange(range); }, [range]);

  const { from, to } = useMemo(() => getBounds(anchor, range), [anchor, range]);

  useEffect(() => {
    if (!types.length) {
      setEvents([]);
      setLoading(false);
      return;
    }
    const params = { from: from.toISOString(), to: to.toISOString() };
    if (types.length < allTypesCount) params.types = types.join(',');
    if (tag) params.tag = tag;
    if (!showHolidays) {
      const visible = realCalendars(calendars).filter((c) => !c.hidden).map((c) => c._id);
      if (!visible.length) {
        setEvents([]);
        setLoading(false);
        return;
      }
      params.calendars = visible.join(',');
    }

    let active = true;
    setLoading(true);
    getEvents(params)
      .then((data) => {
        if (!active) return;
        onError('');
        setEvents(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        onError(errorText(err));
        setLoading(false);
      });
    return () => { active = false; };
  }, [from, to, types, allTypesCount, tag, showHolidays, calendars, refreshKey, onError]);

  const groups = useMemo(() => groupByDay(events, from, to), [events, from, to]);
  const todayKey = dayjs().format('YYYY-MM-DD');

  const step = (dir) => {
    if (range === 'day') setAnchor((d) => d.add(dir, 'day'));
    else if (range === 'month') setAnchor((d) => d.add(dir, 'month'));
    else setAnchor((d) => d.add(dir * 7, 'day'));
  };

  const toggleTask = async (e, ev) => {
    e.stopPropagation();
    try {
      await updateEvent(ev._id, { done: !ev.done });
      onChanged();
    }
    catch (err) { onError(errorText(err)); }
  };

  return (
    <div className="agenda">
      <div className="agenda-toolbar">
        <div className="agenda-nav">
          <button type="button" className="btn btn-ghost btn-compact" onClick={() => step(-1)} aria-label={t('agenda.previous')}>‹</button>
          <button type="button" className="btn btn-ghost btn-compact" onClick={() => step(1)} aria-label={t('agenda.next')}>›</button>
          <button type="button" className="btn btn-ghost btn-compact" onClick={() => setAnchor(dayjs().startOf('day'))}>{t('common.today')}</button>
        </div>
        <h2 className="agenda-title">{formatHeader(from, to, range, lang)}</h2>
        <div className="segmented" role="group" aria-label={t('agenda.range')}>
          {RANGES.map(([r, labelKey]) => (
            <button
              key={r}
              type="button"
              className={range === r ? 'active' : ''}
              aria-pressed={range === r}   // screen readers: which range is on, not only the color
              onClick={() => setRange(r)}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
      </div>

      <div className="agenda-body">
        {loading && <p className="muted agenda-empty">{t('common.loading')}</p>}
        {!loading && groups.length === 0 && (
          <div className="agenda-empty">
            <p className="muted">{t('agenda.empty')}</p>
            <button type="button" className="btn btn-ghost" onClick={() => navigate(`/events/new?start=${from.toISOString()}`)}>
              {t('agenda.addEvent')}
            </button>
          </div>
        )}
        {!loading && groups.map(([dayKey, items]) => (
          <section key={dayKey} className="agenda-day">
            <h3 className={`agenda-day-head${dayKey === todayKey ? ' is-today' : ''}`}>
              <span>{dayjs(dayKey).locale(lang).format('ddd, D MMMM YYYY')}</span>
              {dayKey === todayKey && <span className="today-pill">{t('common.today')}</span>}
            </h3>
            <ul className="agenda-list">
              {items.map((ev) => {
                const canEdit = !ev.readOnly && (ev.creator?._id === userId || roleByCalendar[ev.calendar] === 'owner');
                return (
                  <li key={`${dayKey}-${ev._id}`} className={`agenda-item${ev.type === 'task' && ev.done ? ' is-done' : ''}`}>
                    {/* the whole row opens the event with the mouse; for the keyboard and screen readers
                        the title is the button (a row with role="button" can't hold the checkbox and the tag button) */}
                    <div className="agenda-row" onClick={() => onSelectEvent(ev)}>
                      <span className="agenda-time">{formatRowTime(ev, lang, t('common.allDay'))}</span>
                      <span className="cal-dot" style={{ '--dot': ev.color }} />
                      {ev.type === 'task' && canEdit && (
                        <input
                          type="checkbox"
                          checked={!!ev.done}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => toggleTask(e, ev)}
                          aria-label={t('agenda.markDone', { title: ev.title })}
                        />
                      )}
                      {/* no onClick of its own: its click (also Enter / Space) bubbles up to the row */}
                      <button type="button" className="agenda-item-title">{ev.title}</button>
                      <span className="agenda-meta">
                        <span className={`type-badge type-${ev.type}`}>{TYPE_KEYS[ev.type] ? t(TYPE_KEYS[ev.type]) : ev.type}</span>
                        {ev.tag && (
                          onPickTag ? (
                            <button
                              type="button"
                              className="tag tag-btn"
                              onClick={(e) => { e.stopPropagation(); onPickTag(ev.tag); }}
                              title={t('agenda.filterBy', { tag: ev.tag })}
                            >
                              #{ev.tag}
                            </button>
                          ) : (
                            <span className="tag">#{ev.tag}</span>
                          )
                        )}
                        {ev.location && <span className="muted agenda-loc">· {ev.location}</span>}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}


export default AgendaView;
