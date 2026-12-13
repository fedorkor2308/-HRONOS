import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getSharedEvent, copySharedEvent } from '../api/events';
import { errorText } from '../api/client';
import { fetchCalendars, realCalendars } from '../store/calendarsSlice';
import { formatEventTime } from '../utils/dates';
import EventChat from '../components/EventChat';
import './CalendarPage.css';


const TYPE_NAMES = { arrangement: 'Arrangement', reminder: 'Reminder', task: 'Task' };


function SharedEventPage() {
  const { token } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { token: authToken } = useSelector((state) => state.auth);
  const { items } = useSelector((state) => state.calendars);
  const calendars = realCalendars(items);

  const [event, setEvent] = useState(null);
  const [calendarId, setCalendarId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEvent(null);
    setError('');
    getSharedEvent(token)
      .then(setEvent)
      .catch((err) => setError(errorText(err)));
  }, [token]);

  useEffect(() => {
    if (authToken && !items.length) {
      dispatch(fetchCalendars());
    }
  }, [authToken, items.length, dispatch]);

  useEffect(() => {
    if (calendars.length && !calendarId) {
      setCalendarId(calendars.find((c) => c.isMyMain)?._id || calendars[0]._id);
    }
  }, [calendars, calendarId]);

  const onAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const saved = await copySharedEvent(token, calendarId || undefined);
      navigate('/', {
        state: {
          date: saved.start,
          notice: `Event "${saved.title}" added to your calendar.`,
        },
      });
    }
    catch (err) {
      setError(errorText(err));
      setSaving(false);
    }
  };

  if (!event) {
    return (
      <section className="shared-card">
        {error ? <p className="form-error" role="alert">{error}</p> : <p>Loading...</p>}
        <p className="auth-switch"><Link to="/">Go to Chronos</Link></p>
      </section>
    );
  }

  return (
    <section className="shared-card">
      <div className="preview">
        <p>
          <span className="cal-dot" style={{ background: event.color }} />
          <span className={`type-badge type-${event.type}`}>{TYPE_NAMES[event.type] || event.type}</span>
          {event.tag && <span className="tag">#{event.tag}</span>}
        </p>
        <h1>{event.title}</h1>
        <p className="preview-time">{formatEventTime(event)}</p>

        {event.location && <p><b>Where:</b> {event.location}</p>}
        {event.type === 'task' && (
          <p><b>Priority:</b> {event.priority}</p>
        )}
        {event.description && <p className="preview-desc">{event.description}</p>}
        {event.creator && (
          <p className="muted">
            Shared by {event.creator.fullName || event.creator.login}
            {event.calendar?.name ? ` · ${event.calendar.name}` : ''}
          </p>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      {!authToken ? (
        <div className="shared-actions">
          <p className="muted">Log in or create an account to save this event to your calendar and join the chat.</p>
          <div className="modal-actions">
            <Link to="/login" state={{ from: location.pathname }} className="btn btn-ghost">Log in</Link>
            <Link to="/register" state={{ from: location.pathname }} className="btn">Sign up</Link>
          </div>
        </div>
      ) : (
        <>
          <EventChat shareToken={token} />
          <form className="form shared-actions" onSubmit={onAdd}>
            {calendars.length > 0 && (
              <label className="field">
                <span>Save to calendar</span>
                <select value={calendarId} onChange={(e) => setCalendarId(e.target.value)}>
                  {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <button type="submit" className="btn btn-full" disabled={saving}>
              {saving ? 'Adding...' : 'Add to my calendar'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}


export default SharedEventPage;
