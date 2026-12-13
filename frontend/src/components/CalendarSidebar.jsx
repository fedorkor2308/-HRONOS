import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { createCalendar, updateMySettings } from '../api/calendars';
import { errorText } from '../api/client';
import { fetchCalendars } from '../store/calendarsSlice';


const TYPE_LABELS = { arrangement: 'Arrangements', reminder: 'Reminders', task: 'Tasks' };


function CalendarSidebar({
  calendars, showHolidays, onToggleHolidays, types, allTypes, onToggleType,
  tagInput, onTagChange, availableTags = [], activeTag = '', onPickTag, onError, startOpen,
}) {
  const dispatch = useDispatch();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#2e9e6b');

  // checkbox = "show this calendar"; saved on the server (hidden is per user, others are not affected)
  const toggleCalendar = async (calendar) => {
    try {
      await updateMySettings(calendar._id, { hidden: !calendar.hidden });
      dispatch(fetchCalendars());   // new list -> CalendarPage's loadEvents changes -> events reload
    }
    catch (err) { onError(errorText(err)); }
  };

  const addCalendar = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      await createCalendar({ name: newName.trim(), color: newColor });
      setNewName('');
      setAdding(false);
      dispatch(fetchCalendars());
    }
    catch (err) { onError(errorText(err)); }
  };

  return (
    <aside className="sidebar">
      <details open={startOpen}>
        <summary>Calendars &amp; filters</summary>

        <h3>My calendars</h3>
        <ul className="cal-list">
          {calendars.map((c) => (
            <li key={c._id}>
              <label className="cal-item">
                <input
                  type="checkbox"
                  checked={c.virtual ? showHolidays : !c.hidden}
                  disabled={c.isMyMain}   // my main calendar can't be hidden (spec), a shared one can
                  onChange={() => (c.virtual ? onToggleHolidays() : toggleCalendar(c))}
                  style={{ accentColor: c.color }}
                />
                <span className="cal-dot" style={{ background: c.color }} />
                <span className="cal-name" title={c.name}>
                  {c.name}
                  {c.role === 'member' && <span className="muted"> · {c.owner?.login}</span>}
                </span>
              </label>
              {!c.virtual && (
                <Link to={`/calendars/${c._id}`} className="cal-settings" aria-label={`Settings of ${c.name}`} title="Settings">⚙</Link>
              )}
            </li>
          ))}
        </ul>

        {adding ? (
          <form className="cal-add" onSubmit={addCalendar}>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Calendar name"
              maxLength={50}
              autoFocus
            />
            <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} aria-label="Color" />
            <button type="submit" className="btn" disabled={!newName.trim()}>Add</button>
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          </form>
        ) : (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setAdding(true)}>+ New calendar</button>
        )}

        <h3>Show</h3>
        <ul className="cal-list">
          {allTypes.map((t) => (
            <li key={t}>
              <label className="cal-item">
                <input type="checkbox" checked={types.includes(t)} onChange={() => onToggleType(t)} />
                <span className={`type-badge type-${t}`}>{TYPE_LABELS[t]}</span>
              </label>
            </li>
          ))}
        </ul>

        <label className="field">
          <span>Tag (e.g. work, home)</span>
          <div className="tag-input-wrap">
            <input value={tagInput} onChange={(e) => onTagChange(e.target.value)} placeholder="all tags" maxLength={30} />
            {tagInput && (
              <button type="button" className="tag-clear" onClick={() => onPickTag('')} aria-label="Clear tag filter">×</button>
            )}
          </div>
        </label>

        {availableTags.length > 0 && (
          <div className="tag-chips" role="group" aria-label="Filter by tag">
            <button
              type="button"
              className={`tag-chip${!activeTag ? ' active' : ''}`}
              onClick={() => onPickTag('')}
            >
              All
            </button>
            {availableTags.map((t) => (
              <button
                key={t}
                type="button"
                className={`tag-chip${activeTag === t ? ' active' : ''}`}
                onClick={() => onPickTag(activeTag === t ? '' : t)}
              >
                #{t}
              </button>
            ))}
          </div>
        )}
      </details>
    </aside>
  );
}


export default CalendarSidebar;

// <details>/<summary> = a native html collapsible block: open on desktop, closed on phones (startOpen)
// style={{ accentColor }} colors the checkbox with the calendar color
// holidays is a virtual calendar: its checkbox only changes a local filter, there is nothing to save on the server