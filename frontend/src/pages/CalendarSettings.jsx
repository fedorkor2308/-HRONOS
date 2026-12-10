import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getCalendar, updateCalendar, deleteCalendar, updateMySettings,
  getMembers, removeMember, inviteToCalendar, getInvitations,
} from '../api/calendars';
import { errorText } from '../api/client';
import { fetchCalendars } from '../store/calendarsSlice';
import './CalendarSettings.css';


function CalendarSettings() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const [calendar, setCalendar] = useState(null);
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', color: '#4f6bed' });
  const [inviteEmail, setInviteEmail] = useState('');
  const [message, setMessage] = useState(null);   // { type: 'ok' | 'error', text, link? }

  const isOwner = calendar?.role === 'owner';

  // loads everything this page shows; called again after each change
  const load = useCallback(async () => {
    try {
      const cal = await getCalendar(id);
      setCalendar(cal);
      setForm({ name: cal.name, description: cal.description || '', color: cal.calendarColor });
      setMembers(await getMembers(id));
      setInvitations(cal.role === 'owner' ? await getInvitations(id) : []);   // only the owner may see invites
    }
    catch (err) { setMessage({ type: 'error', text: errorText(err) }); }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // the color picker fires onChange many times while dragging -> save only 500 ms after the last change
  const [myColor, setMyColor] = useState('#4f6bed');
  useEffect(() => { if (calendar) setMyColor(calendar.color); }, [calendar]);
  useEffect(() => {
    if (!calendar || myColor === calendar.color) return;
    const timer = setTimeout(() => run(() => updateMySettings(id, { color: myColor }), 'Your color saved.'), 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myColor]);

  // every action below: call the api, show a message, reload the page data and the sidebar list
  const run = async (action, okText) => {
    try {
      const result = await action();
      setMessage({ type: 'ok', text: okText, link: result?.previewUrl });
      await load();
      dispatch(fetchCalendars());
    }
    catch (err) { setMessage({ type: 'error', text: errorText(err) }); }
  };

  const onSave = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setMessage({ type: 'error', text: 'Name is required.' });
    run(() => updateCalendar(id, { name: form.name.trim(), description: form.description.trim(), color: form.color }), 'Calendar saved.');
  };

  const onInvite = (e) => {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;
    run(async () => {
      const result = await inviteToCalendar(id, email);
      setInviteEmail('');
      return result;
    }, `Invitation sent to ${email}.`);
  };

  const onDelete = async () => {
    if (!window.confirm(`Delete "${calendar.name}" and all its events? This cannot be undone.`)) return;
    try {
      await deleteCalendar(id);
      dispatch(fetchCalendars());
      navigate('/', { state: { notice: 'Calendar deleted.' } });
    }
    catch (err) { setMessage({ type: 'error', text: errorText(err) }); }
  };

  const onLeave = async () => {
    if (!window.confirm(`Leave "${calendar.name}"? You will need a new invitation to come back.`)) return;
    try {
      await removeMember(id, user._id);
      dispatch(fetchCalendars());
      navigate('/', { state: { notice: 'You left the calendar.' } });
    }
    catch (err) { setMessage({ type: 'error', text: errorText(err) }); }
  };

  if (!calendar) {
    return <p className={message ? 'form-error' : ''}>{message?.text || 'Loading...'}</p>;
  }

  return (
    <section className="settings">
      <Link to="/" className="back-link">← Back to calendar</Link>
      <h1>
        <span className="cal-dot big" style={{ background: calendar.color }} />
        {calendar.name}
        {calendar.isMain && <span className="type-badge">main</span>}
      </h1>

      {message && (
        <p className={message.type === 'ok' ? 'notice' : 'form-error'} role="status">
          {message.text}
          {message.link && <> <a href={message.link} target="_blank" rel="noreferrer">Open test email</a></>}
        </p>
      )}

      {isOwner && (
        <div className="settings-card">
          <h2>Calendar</h2>
          <form className="form" onSubmit={onSave} noValidate>
            <label className="field">
              <span>Name</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={50} />
            </label>
            <label className="field">
              <span>Description</span>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} maxLength={300} />
            </label>
            <label className="field color-field">
              <span>Default event color</span>
              <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            </label>
            <div className="modal-actions">
              {!calendar.isMain && <button type="button" className="btn btn-danger" onClick={onDelete}>Delete calendar</button>}
              <button type="submit" className="btn">Save</button>
            </div>
          </form>
        </div>
      )}

      {!isOwner && calendar.description && <p>{calendar.description}</p>}

      <div className="settings-card">
        <h2>Only for me</h2>
        <p className="muted">These settings change only how you see this calendar.</p>
        <div className="my-settings">
          <label className="field color-field">
            <span>My event color</span>
            <input type="color" value={myColor} onChange={(e) => setMyColor(e.target.value)} />
          </label>
          {calendar.color !== calendar.calendarColor && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => run(() => updateMySettings(id, { color: null }), 'Color reset.')}>
              Use calendar color
            </button>
          )}
          {!calendar.isMyMain && (
            <label className="check">
              <input
                type="checkbox"
                checked={calendar.hidden}
                onChange={(e) => run(() => updateMySettings(id, { hidden: e.target.checked }), e.target.checked ? 'Calendar hidden.' : 'Calendar shown.')}
              />
              Hide from my calendar view
            </label>
          )}
        </div>
      </div>

      <div className="settings-card">
        <h2>People ({members.length})</h2>
        <ul className="member-list">
          {members.map((m) => (
            <li key={m.user._id}>
              <span className="cal-dot" style={{ background: m.color }} />
              <span className="member-name">
                {m.user.fullName || m.user.login}
                {m.user._id === user?._id && ' (you)'}
                <span className="muted"> · {m.user.email}</span>
              </span>
              <span className="type-badge">{m.role}</span>
              {isOwner && m.role !== 'owner' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => window.confirm(`Remove ${m.user.login}?`) && run(() => removeMember(id, m.user._id), `${m.user.login} removed.`)}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>

        {isOwner && (
          <>
            <form className="invite-form" onSubmit={onInvite} noValidate>
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="friend@mail.com"
                aria-label="Email to invite"
              />
              <button type="submit" className="btn" disabled={!inviteEmail.trim()}>Invite</button>
            </form>
            {invitations.length > 0 && (
              <>
                <h3>Waiting for answer</h3>
                <ul className="member-list">
                  {invitations.map((inv) => (
                    <li key={inv._id}>
                      <span className="member-name">{inv.email}</span>
                      <span className="muted">until {new Date(inv.expiresAt).toLocaleDateString('en-GB')}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="muted small">
              Members can add events and edit or delete their own. As the owner you can edit or delete any event.
            </p>
          </>
        )}

        {!isOwner && (
          <button type="button" className="btn btn-danger" onClick={onLeave}>Leave calendar</button>
        )}
      </div>
    </section>
  );
}


export default CalendarSettings;

// what each role sees here (rules from docs/decisions.md, 3):
// - owner: edit name/description/color, delete (not the main calendar), invite, remove members
// - member: own color, hide, member list, leave
// the backend checks all of this again; hiding buttons is only for a clear UI
// "Open test email": in dev the backend uses an ethereal test inbox and returns a preview link instead of really sending