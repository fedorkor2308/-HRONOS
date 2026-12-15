import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import multiMonthPlugin from '@fullcalendar/multimonth';
import enGbLocale from '@fullcalendar/core/locales/en-gb';
import ukLocale from '@fullcalendar/core/locales/uk';
import { getEvents, getEventTags, updateEvent } from '../api/events';
import { errorText } from '../api/client';
import { fetchCalendars, realCalendars } from '../store/calendarsSlice';
import { allDayDate, allDayIso, addDays, localDate } from '../utils/dates';
import { normalizeTag } from '../utils/tags';
import { useI18n } from '../i18n/LanguageContext';
import CalendarSidebar from '../components/CalendarSidebar';
import QuickCreate from '../components/QuickCreate';
import EventPreview from '../components/EventPreview';
import SearchBar from '../components/SearchBar';
import AgendaView from '../components/AgendaView';
import NotebookEvent from '../components/NotebookEvent';
import ViewTabs from '../components/ViewTabs';
import './CalendarPage.css';
import '../styles/notebook-calendar.css';   // FullCalendar as a paper planner


const ALL_TYPES = ['arrangement', 'reminder', 'task'];
const FC_VIEWS = ['multiMonthYear', 'dayGridMonth', 'timeGridWeek', 'timeGridDay'];


// backend event -> the object fullcalendar understands
// the look (hatching in the calendar color, checkbox, "!") is drawn by NotebookEvent, so fullcalendar's own fill is off
function toFcEvent(e, userId, roleByCalendar) {
  const canEdit = !e.readOnly && (e.creator?._id === userId || roleByCalendar[e.calendar] === 'owner');
  return {
    id: e._id,
    title: e.title,   // "done" is shown by the drawn checkbox + strike, not by a "✓" in the text
    start: e.allDay ? allDayDate(e.start) : e.start,   // all-day: plain date string, so no timezone shift
    end: e.allDay ? allDayDate(e.end) : e.end,
    allDay: e.allDay,
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    editable: canEdit,   // drag & drop only for events I may change
    durationEditable: canEdit && e.type !== 'reminder',   // a reminder is a moment, it can't be stretched
    classNames: [`ev-${e.type}`, e.done ? 'ev-done' : ''],
    extendedProps: { raw: e },   // keep the original object for the preview
  };
}


function readSaved(key, fallback) {   // localStorage can be blocked (private mode), never let it crash the page
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  }
  catch { return fallback; }
}


function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}


// FullCalendar's own markup has a few accessibility gaps and no options for them, so they are patched here:
// - the arrow icons in prev/next are role="img" without a name (the button already has a title) -> hidden
// - "+2 more" is an <a> without href that says aria-expanded -> it is really a button
// - in the time grid the week number link sits inside a header cell hidden from screen readers
//   (aria-hidden) but can still get Tab focus -> taken out of Tab; keyboard users switch to the week with the tabs
function hideFcIcons(root) {
  root?.querySelectorAll('.fc-icon:not([aria-hidden])').forEach((el) => el.setAttribute('aria-hidden', 'true'));
}

function moreLinkAsButton({ el }) {
  el.setAttribute('role', 'button');
}

function weekNumberOutOfHiddenTab({ el }) {
  if (!el.closest('[aria-hidden="true"]')) return;
  const link = el.matches('[tabindex]') ? el : el.querySelector('[tabindex]');
  link?.setAttribute('tabindex', '-1');
}


function CalendarPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { lang, t } = useI18n();
  const calendarRef = useRef(null);   // gives access to the fullcalendar api (refetch, gotoDate...)
  const mainRef = useRef(null);
  const { user } = useSelector((state) => state.auth);
  const { items: calendars } = useSelector((state) => state.calendars);

  // filters, remembered in localStorage so they survive a reload
  const [types, setTypes] = useState(() => readSaved('filter.types', ALL_TYPES));
  const [showHolidays, setShowHolidays] = useState(() => readSaved('filter.holidays', true));
  const [tagInput, setTagInput] = useState('');
  const [tag, setTag] = useState('');   // tagInput after a short pause (see debounce below)
  const [availableTags, setAvailableTags] = useState([]);

  const [selection, setSelection] = useState(null);   // empty slot clicked -> QuickCreate
  const [preview, setPreview] = useState(null);   // event clicked -> EventPreview
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');   // message from the editor page
  const isSmall = window.innerWidth < 700;   // phones start in day view
  const [mode, setMode] = useState(() => (readSaved('calendar.mode', 'calendar') === 'agenda' ? 'agenda' : 'calendar'));
  const [agendaRefresh, setAgendaRefresh] = useState(0);
  const [agendaFocusDate, setAgendaFocusDate] = useState(location.state?.date || null);
  const savedFcView = readSaved('calendar.view', isSmall ? 'timeGridDay' : 'timeGridWeek');
  const initialFcView = FC_VIEWS.includes(savedFcView) ? savedFcView : (isSmall ? 'timeGridDay' : 'timeGridWeek');
  const [fcView, setFcView] = useState(initialFcView);   // which fullcalendar view is open, for the bookmark tabs

  useEffect(() => {
    dispatch(fetchCalendars());
  }, [dispatch]);

  useEffect(() => {   // notice/date from the editor are read once; clear them so a reload doesn't show the notice again
    if (location.state) navigate('.', { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => hideFcIcons(mainRef.current));   // after every render: the toolbar is rebuilt on language / screen size change
  useEffect(() => { save('filter.types', types); }, [types]);
  useEffect(() => { save('filter.holidays', showHolidays); }, [showHolidays]);
  useEffect(() => { save('calendar.mode', mode); }, [mode]);

  const loadTags = useCallback(() => {
    getEventTags().then(setAvailableTags).catch(() => {});
  }, []);

  useEffect(() => {
    loadTags();
  }, [calendars, loadTags]);

  useEffect(() => {   // debounce: wait 400 ms after the last key, so we don't load events on every letter
    const timer = setTimeout(() => setTag(normalizeTag(tagInput)), 400);
    return () => clearTimeout(timer);
  }, [tagInput]);

  const roleByCalendar = useMemo(   // { calendarId: 'owner' | 'member' }, recalculated only when calendars change
    () => Object.fromEntries(calendars.map((c) => [c._id, c.role])),
    [calendars],
  );

  // fullcalendar calls this every time it needs events for the visible dates (view change, next/prev, refetch)
  // useCallback: a new function is created only when a filter changes -> fullcalendar notices it and reloads
  const loadEvents = useCallback(async (info, success, failure) => {
    if (!types.length) return success([]);   // all types unchecked = nothing to show
    const params = { from: info.start.toISOString(), to: info.end.toISOString() };
    if (types.length < ALL_TYPES.length) params.types = types.join(',');
    if (tag) params.tag = tag;
    if (!showHolidays) {   // no "calendars" param = backend default (visible calendars + holidays)
      const visible = realCalendars(calendars).filter((c) => !c.hidden).map((c) => c._id);
      if (!visible.length) return success([]);
      params.calendars = visible.join(',');
    }
    try {
      const data = await getEvents(params);
      setError('');
      success(data.map((e) => toFcEvent(e, user?._id, roleByCalendar)));
    }
    catch (err) {
      setError(errorText(err));
      failure(err);
    }
  }, [types, tag, showHolidays, calendars, user, roleByCalendar]);

  const refetch = () => {
    calendarRef.current?.getApi().refetchEvents();
    setAgendaRefresh((n) => n + 1);
    loadTags();
  };

  const pickTag = (value) => {
    const clean = normalizeTag(value);
    setTagInput(clean);
    setTag(clean);
  };

  // click or drag over an empty area -> quick create (no page change, as the spec asks)
  const onSelect = (info) => {
    setSelection({ start: info.start, end: info.end, allDay: info.allDay });
    info.view.calendar.unselect();
  };

  const onEventClick = (info) => {
    info.jsEvent.preventDefault();
    setPreview(info.event.extendedProps.raw);
  };

  // drag & drop / resize -> save the new time; if the backend says no, put the event back
  const onEventChange = async (info) => {
    const ev = info.event;
    const body = ev.allDay
      ? {
        allDay: true,
        start: allDayIso(localDate(ev.start)),
        end: allDayIso(ev.end ? localDate(ev.end) : addDays(localDate(ev.start), 1)),
      }
      : {
        allDay: false,
        start: ev.start.toISOString(),
        end: (ev.end || new Date(ev.start.getTime() + 60 * 60000)).toISOString(),   // moved from all-day row: 1 hour
      };
    try {
      await updateEvent(ev.id, body);
      refetch();
    }
    catch (err) {
      info.revert();
      setError(errorText(err));
    }
  };

  const toggleType = (type) => {
    setTypes(types.includes(type) ? types.filter((t) => t !== type) : [...types, type]);
  };

  // bookmark tab clicked: 'agenda' = the list mode, anything else = a fullcalendar view
  const pickView = (view) => {
    if (view === 'agenda') {
      setMode('agenda');
      return;
    }
    save('calendar.view', view);   // fullcalendar mounts with this view when coming back from the list
    setFcView(view);
    if (mode === 'agenda') setMode('calendar');
    else calendarRef.current?.getApi().changeView(view);
  };

  const goToEvent = (event) => {   // from search results: jump to the date and open the preview
    const targetDate = event.allDay ? allDayDate(event.start) : event.start;
    if (mode === 'agenda') setAgendaFocusDate(targetDate);
    else calendarRef.current?.getApi().gotoDate(targetDate);
    setPreview(event);
  };

  return (
    <div className="calendar-page">
      <h1 className="visually-hidden">{t('nav.calendar')}</h1>
      <div className="calendar-top">
        <SearchBar onPick={goToEvent} />
        <button type="button" className="btn" onClick={() => navigate('/events/new')}>{t('calendar.newEvent')}</button>
      </div>

      {notice && <p className="notice" onClick={() => setNotice('')}>{notice}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="calendar-layout">
        <CalendarSidebar
          calendars={calendars}
          showHolidays={showHolidays}
          onToggleHolidays={() => setShowHolidays(!showHolidays)}
          types={types}
          allTypes={ALL_TYPES}
          onToggleType={toggleType}
          tagInput={tagInput}
          onTagChange={setTagInput}
          availableTags={availableTags}
          activeTag={tag}
          onPickTag={pickTag}
          onError={setError}
          startOpen={!isSmall}
        />

        <div className="calendar-main" ref={mainRef}>
          <ViewTabs value={mode === 'agenda' ? 'agenda' : fcView} onChange={pickView} />
          {mode === 'agenda' ? (
            <AgendaView
              calendars={calendars}
              showHolidays={showHolidays}
              types={types}
              allTypesCount={ALL_TYPES.length}
              tag={tag}
              userId={user?._id}
              roleByCalendar={roleByCalendar}
              refreshKey={agendaRefresh}
              focusDate={agendaFocusDate}
              onSelectEvent={setPreview}
              onPickTag={pickTag}
              onChanged={refetch}
              onError={setError}
            />
          ) : (
            <FullCalendar
              ref={calendarRef}
              plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, multiMonthPlugin]}
              locale={lang === 'uk' ? ukLocale : enGbLocale}   // dates as 30/11 (day first), not 11/30 like the default US english
              initialView={initialFcView}
              initialDate={location.state?.date}
              headerToolbar={isSmall   // the view switch is the bookmark tabs (ViewTabs), not toolbar buttons
                ? { left: 'prev,next', center: 'title', right: 'today' }
                : { left: 'prev,next today', center: 'title', right: '' }}
              buttonText={{ today: t('common.today') }}
              height="100%"
              firstDay={1}
              weekNumbers
              weekNumberCalculation="ISO"
              weekText={t('calendar.weekPrefix')}
              nowIndicator
              navLinks
              navLinkDayClick="timeGridDay"
              datesSet={(info) => { save('calendar.view', info.view.type); setFcView(info.view.type); hideFcIcons(mainRef.current); }}
              moreLinkDidMount={moreLinkAsButton}
              weekNumberDidMount={weekNumberOutOfHiddenTab}
              scrollTime="08:00:00"
              slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
              eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
              dayMaxEvents
              views={{ multiMonthYear: { dayMaxEvents: 1, multiMonthMinWidth: 260 } }}
              selectable
              selectMirror
              select={onSelect}
              events={loadEvents}
              eventContent={(arg) => <NotebookEvent arg={arg} />}
              eventClick={onEventClick}
              eventDrop={onEventChange}
              eventResize={onEventChange}
            />
          )}
        </div>
      </div>

      {selection && (
        <QuickCreate
          selection={selection}
          calendars={realCalendars(calendars)}
          availableTags={availableTags}
          onClose={() => setSelection(null)}
          onCreated={() => { setSelection(null); refetch(); }}
        />
      )}

      {preview && (
        <EventPreview
          event={preview}
          onClose={() => setPreview(null)}
          onPickTag={(t) => { pickTag(t); setPreview(null); }}
          onChanged={() => { setPreview(null); refetch(); }}
        />
      )}
    </div>
  );
}


export default CalendarPage;

// fullcalendar options used here:
// - weekNumbers + weekNumberCalculation="ISO" + firstDay={1}: ISO week numbers, weeks start on Monday (decisions.md, 5)
// - selectable + select: clicking/dragging on empty space calls onSelect (spec: create without leaving the page)
// - events={loadEvents}: a function, so only the visible range is loaded from the api
// - dayMaxEvents: too many events in a day cell -> "+2 more" link; in the year view only 1 is shown per day
//   (spec: "not every display option fits every representation")
// - editable per event (in toFcEvent): only the creator or the calendar owner can drag an event