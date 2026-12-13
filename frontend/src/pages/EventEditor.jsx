import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createEvent, getEvent, getEventTags, updateEvent, deleteEvent } from '../api/events';
import { errorText } from '../api/client';
import { fetchCalendars, realCalendars } from '../store/calendarsSlice';
import { allDayDate, allDayIso, addDays, toLocalInput, fromLocalInput } from '../utils/dates';
import { normalizeTag, mergeTags } from '../utils/tags';


function defaultNotifyFor(type, user) {
  if (user?.emailNotifications === false) return '';
  if (user?.defaultNotifyBefore !== null && user?.defaultNotifyBefore !== undefined) {
    return String(user.defaultNotifyBefore);
  }
  return type === 'reminder' ? '0' : '';
}


// the form keeps dates as input strings:
// all-day -> 'YYYY-MM-DD' (end INCLUSIVE, like people think), timed -> 'YYYY-MM-DDTHH:mm' local
function emptyForm(params, calendarId, user) {
  const allDay = params.get('allDay') === 'true';
  const start = params.get('start');
  const end = params.get('end');
  const type = params.get('type') || 'arrangement';
  const now = new Date();
  now.setMinutes(0, 0, 0);
  now.setHours(now.getHours() + 1);   // default: next full hour
  return {
    type,
    title: params.get('title') || '',
    calendar: params.get('calendar') || calendarId || '',
    allDay,
    start: start ? (allDay ? allDayDate(start) : toLocalInput(start)) : toLocalInput(now),
    end: end ? (allDay ? addDays(allDayDate(end), -1) : toLocalInput(end)) : '',
    description: '',
    tag: normalizeTag(params.get('tag') || ''),
    location: '',
    invitees: '',
    remindAt: '',
    notifyBefore: defaultNotifyFor(type, user),   // reminders email "at start" by default, others off
    priority: 'medium',
    done: false,
  };
}


// options of the "Email reminder" select: value = minutes before start, '' = no email
const NOTIFY_OPTIONS = [
  ['', 'No email'],
  ['0', 'At start'],
  ['5', '5 minutes before'],
  ['15', '15 minutes before'],
  ['30', '30 minutes before'],
  ['60', '1 hour before'],
  ['1440', '1 day before'],
];


function fromEvent(e) {   // backend event -> form strings
  return {
    type: e.type,
    title: e.title,
    calendar: e.calendar,
    allDay: e.allDay,
    start: e.allDay ? allDayDate(e.start) : toLocalInput(e.start),
    end: e.allDay ? addDays(allDayDate(e.end), -1) : toLocalInput(e.end),
    description: e.description || '',
    tag: e.tag || '',
    location: e.location || '',
    invitees: (e.invitees || []).join(', '),
    remindAt: e.remindAt ? toLocalInput(e.remindAt) : '',
    notifyBefore: e.notifyBefore === null || e.notifyBefore === undefined ? '' : String(e.notifyBefore),
    priority: e.priority || 'medium',
    done: !!e.done,
  };
}


function toBody(form, isNew) {   // form strings -> what the backend expects
  const body = {
    title: form.title.trim(),
    description: form.description.trim(),
    tag: normalizeTag(form.tag),
    allDay: form.allDay,
    notifyBefore: form.notifyBefore === '' ? null : Number(form.notifyBefore),   // null = no email reminder
  };
  if (isNew) {
    body.type = form.type;
    body.calendar = form.calendar;
  }
  if (form.allDay) {
    body.start = allDayIso(form.start);
    body.end = allDayIso(addDays(form.end || form.start, 1));   // inclusive end in the form -> exclusive in the db
  }
  else {
    body.start = fromLocalInput(form.start);
    if (form.end && form.type !== 'reminder') body.end = fromLocalInput(form.end);
  }
  if (form.type === 'arrangement') {
    body.location = form.location.trim();
    body.invitees = form.invitees.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);   // "a@x.com, b@y.com"
  }
  if (form.type === 'reminder' && form.remindAt) body.remindAt = fromLocalInput(form.remindAt);
  if (form.type === 'task') {
    body.priority = form.priority;
    body.done = form.done;
  }
  return body;
}


function validate(form) {
  if (!form.title.trim()) return 'Title is required.';
  if (!form.start) return 'Start is required.';
  if (form.end && form.type !== 'reminder' && form.end < form.start) return 'End must be after start.';   // same format strings compare correctly
  return '';
}


function EventEditor() {
  const { id } = useParams();   // /events/:id/edit -> edit, /events/new -> create
  const isNew = !id;
  const [params] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { items } = useSelector((state) => state.calendars);
  const calendars = realCalendars(items);

  const [form, setForm] = useState(null);
  const [canEdit, setCanEdit] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [userTags, setUserTags] = useState([]);

  useEffect(() => {
    getEventTags().then(setUserTags).catch(() => {});
  }, []);

  useEffect(() => {
    if (!items.length) dispatch(fetchCalendars());   // page opened directly by url
  }, [items.length, dispatch]);

  useEffect(() => {   // fill the form: from the url (new) or from the api (edit)
    if (isNew) {
      if (calendars.length && user && !form) setForm(emptyForm(params, calendars.find((c) => c.isMyMain)?._id, user));
      return;
    }
    getEvent(id)
      .then((e) => { setForm(fromEvent(e)); setCanEdit(e.canEdit); })
      .catch((err) => setError(errorText(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isNew, calendars.length, user]);

  if (!form) return <p>{error || 'Loading...'}</p>;

  const set = (field, value) => setForm({ ...form, [field]: value });
  const onChange = (e) => {
    const { name, value } = e.target;
    if (name === 'type' && value === 'reminder' && form.notifyBefore === '') {   // switching to reminder turns the email on
      return setForm({ ...form, type: value, notifyBefore: '0' });
    }
    set(name, e.target.type === 'checkbox' ? e.target.checked : value);
  };

  const toggleAllDay = (e) => {   // convert the dates when switching, so the user doesn't lose them
    const allDay = e.target.checked;
    setForm({
      ...form,
      allDay,
      start: allDay ? form.start.slice(0, 10) : `${form.start}T09:00`,
      end: form.end ? (allDay ? form.end.slice(0, 10) : `${form.end}T10:00`) : '',
    });
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const problem = validate(form);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      const body = toBody(form, isNew);
      const saved = isNew ? await createEvent(body) : await updateEvent(id, body);
      const sent = saved.invites?.filter((i) => i.sent).length;
      navigate('/', {
        state: {
          date: body.start,   // the calendar opens on the event's date
          notice: sent ? `Saved. Invitations sent to ${sent} ${sent === 1 ? 'person' : 'people'}.` : 'Saved.',
        },
      });
    }
    catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!window.confirm(`Delete "${form.title}"?`)) return;
    try {
      await deleteEvent(id);
      navigate('/', { state: { notice: 'Event deleted.' } });
    }
    catch (err) { setError(errorText(err)); }
  };

  if (!canEdit) {
    return <p className="form-error">You can edit only your own events (or any event in calendars you own).</p>;
  }

  const dateType = form.allDay ? 'date' : 'datetime-local';

  return (
    <section className="editor">
      <h1>{isNew ? 'New event' : 'Edit event'}</h1>
      <form className="form" onSubmit={onSubmit} noValidate>
        {isNew && (
          <fieldset className="type-switch">
            <legend>Type</legend>
            {['arrangement', 'reminder', 'task'].map((t) => (
              <label key={t} className={form.type === t ? 'active' : ''}>
                <input type="radio" name="type" value={t} checked={form.type === t} onChange={onChange} />
                {t[0].toUpperCase() + t.slice(1)}
              </label>
            ))}
          </fieldset>
        )}

        <label className="field">
          <span>Title *</span>
          <input name="title" value={form.title} onChange={onChange} maxLength={100} autoFocus />
        </label>

        {isNew && (
          <label className="field">
            <span>Calendar</span>
            <select name="calendar" value={form.calendar} onChange={onChange}>
              {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </label>
        )}

        <label className="check">
          <input type="checkbox" checked={form.allDay} onChange={toggleAllDay} /> All day
        </label>

        <div className="field-row">
          <label className="field">
            <span>{form.type === 'reminder' ? 'When *' : 'Start *'}</span>
            <input type={dateType} name="start" value={form.start} onChange={onChange} />
          </label>
          {form.type !== 'reminder' && (
            <label className="field">
              <span>End {form.type === 'arrangement' && !form.allDay ? '(empty = 1 hour)' : ''}</span>
              <input type={dateType} name="end" value={form.end} onChange={onChange} min={form.start} />
            </label>
          )}
        </div>

        <label className="field">
          <span>Email reminder (sent to you)</span>
          <select name="notifyBefore" value={form.notifyBefore} onChange={onChange}>
            {NOTIFY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {user?.emailNotifications === false && (
          <p className="muted notify-hint">Email notifications are currently turned off in your notification settings.</p>
        )}

        {form.type === 'arrangement' && (
          <>
            <label className="field">
              <span>Location</span>
              <input name="location" value={form.location} onChange={onChange} maxLength={200} />
            </label>
            <label className="field">
              <span>Invite by email (separate with commas)</span>
              <input name="invitees" value={form.invitees} onChange={onChange} placeholder="friend@mail.com, colleague@mail.com" />
            </label>
          </>
        )}

        {form.type === 'reminder' && (
          <label className="field">
            <span>Or remind me at an exact time (optional, replaces the option above)</span>
            <input type="datetime-local" name="remindAt" value={form.remindAt} onChange={onChange} />
          </label>
        )}

        {form.type === 'task' && (
          <div className="field-row">
            <label className="field">
              <span>Priority</span>
              <select name="priority" value={form.priority} onChange={onChange}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" name="done" checked={form.done} onChange={onChange} /> Done
            </label>
          </div>
        )}

        <label className="field">
          <span>Description</span>
          <textarea name="description" value={form.description} onChange={onChange} rows={4} maxLength={1000} />
        </label>

        <label className="field">
          <span>Tag (e.g. work, home)</span>
          <input name="tag" value={form.tag} onChange={onChange} maxLength={30} placeholder="work, home, study..." />
        </label>
        <div className="tag-chips" role="group" aria-label="Suggested tags">
          {mergeTags(userTags).map((t) => {
            const active = normalizeTag(form.tag) === t;
            return (
              <button
                key={t}
                type="button"
                className={`tag-chip${active ? ' active' : ''}`}
                onClick={() => set('tag', active ? '' : t)}
              >
                #{t}
              </button>
            );
          })}
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="modal-actions">
          {!isNew && <button type="button" className="btn btn-danger" onClick={onDelete}>Delete</button>}
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </section>
  );
}


export default EventEditor;

// this is the "special button" way of creating events from the spec (separate page);
// the other way is QuickCreate (click on the calendar, no page change)
// only fields of the chosen type are shown, so the form stays short (spec: simple for inexperienced users)
// type and calendar can't be changed after creation (the backend ignores them too)