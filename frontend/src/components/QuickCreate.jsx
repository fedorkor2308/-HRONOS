import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { createEvent } from '../api/events';
import { errorText } from '../api/client';
import { allDayIso, localDate, formatEventTime } from '../utils/dates';
import { normalizeTag, mergeTags } from '../utils/tags';
import Modal from './Modal';


const ONE_SLOT_MS = 30 * 60000;   // one click in the week view selects one 30 min slot


// turns the fullcalendar selection into what the backend expects
function selectionToTimes({ start, end, allDay }) {
  if (allDay) return { allDay: true, start: allDayIso(localDate(start)), end: allDayIso(localDate(end)) };
  const times = { allDay: false, start: start.toISOString() };
  // a single click = no end -> the backend uses the type's default (60 min for arrangements)
  // a real drag (longer than one slot) = the user chose the end
  if (end - start > ONE_SLOT_MS) times.end = end.toISOString();
  return times;
}


function QuickCreate({ selection, calendars, availableTags = [], onClose, onCreated }) {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const main = calendars.find((c) => c.isMyMain);
  const [title, setTitle] = useState('');
  const [type, setType] = useState(selection.allDay ? 'task' : 'arrangement');
  const [calendar, setCalendar] = useState(main?._id || calendars[0]?._id || '');
  const [tag, setTag] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const times = selectionToTimes(selection);
  const preview = formatEventTime({ ...times, end: times.end || times.start });   // text like "Wed, 10 Dec 2026, 14:00"

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return setError('Title is required.');
    setSaving(true);
    try {
      // a reminder created here gets an email at its time; other types have no email unless set in the full editor
      let notifyBefore = null;
      if (user?.emailNotifications !== false) {
        if (user?.defaultNotifyBefore !== null && user?.defaultNotifyBefore !== undefined) {
          notifyBefore = user.defaultNotifyBefore;
        }
        else if (type === 'reminder') {
          notifyBefore = 0;
        }
      }
      const cleanTag = normalizeTag(tag);
      await createEvent({
        type,
        title: title.trim(),
        calendar,
        ...times,
        ...(cleanTag ? { tag: cleanTag } : {}),
        notifyBefore,
      });
      onCreated();
    }
    catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  };

  // "More options" opens the full editor with what was already filled in (passed in the url)
  const moreOptions = () => {
    const params = new URLSearchParams({ type, title, calendar, allDay: times.allDay, start: times.start });
    if (times.end) params.set('end', times.end);
    const cleanTag = normalizeTag(tag);
    if (cleanTag) params.set('tag', cleanTag);
    navigate(`/events/new?${params}`);
  };

  return (
    <Modal title="New event" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <p className="muted">{preview}{!times.allDay && !times.end && type === 'arrangement' ? ' (1 hour)' : ''}</p>
        <label className="field">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} autoFocus />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Type</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="arrangement">Arrangement</option>
              <option value="reminder">Reminder</option>
              <option value="task">Task</option>
            </select>
          </label>
          <label className="field">
            <span>Calendar</span>
            <select value={calendar} onChange={(e) => setCalendar(e.target.value)}>
              {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Tag (optional)</span>
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="work, home..." maxLength={30} />
        </label>
        <div className="tag-chips" role="group" aria-label="Suggested tags">
          {mergeTags(availableTags).slice(0, 6).map((t) => {
            const active = normalizeTag(tag) === t;
            return (
              <button
                key={t}
                type="button"
                className={`tag-chip${active ? ' active' : ''}`}
                onClick={() => setTag(active ? '' : t)}
              >
                #{t}
              </button>
            );
          })}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={moreOptions}>More options</button>
          <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}


export default QuickCreate;

// only 3 fields on purpose: the spec wants forms "simple and understandable for inexperienced users"
// everything else (description, location, invitees, priority...) is in the full editor ("More options")