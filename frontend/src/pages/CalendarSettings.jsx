import { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getCalendar, updateCalendar, deleteCalendar, updateMySettings,
  getMembers, removeMember, inviteToCalendar, getInvitations,
} from '../api/calendars';
import { errorText } from '../api/client';
import { fetchCalendars } from '../store/calendarsSlice';
import { useI18n } from '../i18n/LanguageContext';
import './CalendarSettings.css';


function CalendarSettings() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { lang, t } = useI18n();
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
    const timer = setTimeout(() => run(() => updateMySettings(id, { color: myColor }), t('settings.colorSaved')), 500);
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
    if (!form.name.trim()) return setMessage({ type: 'error', text: t('settings.nameRequired') });
    run(() => updateCalendar(id, { name: form.name.trim(), description: form.description.trim(), color: form.color }), t('settings.saved'));
  };

  const onInvite = (e) => {
    e.preventDefault();
    const email = inviteEmail.trim();
    if (!email) return;
    run(async () => {
      const result = await inviteToCalendar(id, email);
      setInviteEmail('');
      return result;
    }, t('settings.inviteSent', { email }));
  };

  const onDelete = async () => {
    if (!window.confirm(t('settings.deleteConfirm', { name: calendar.name }))) return;
    try {
      await deleteCalendar(id);
      dispatch(fetchCalendars());
      navigate('/', { state: { notice: t('settings.deleted') } });
    }
    catch (err) { setMessage({ type: 'error', text: errorText(err) }); }
  };

  const onLeave = async () => {
    if (!window.confirm(t('settings.leaveConfirm', { name: calendar.name }))) return;
    try {
      await removeMember(id, user._id);
      dispatch(fetchCalendars());
      navigate('/', { state: { notice: t('settings.left') } });
    }
    catch (err) { setMessage({ type: 'error', text: errorText(err) }); }
  };

  if (!calendar) {
    return <p className={message ? 'form-error' : ''}>{message?.text || t('common.loading')}</p>;
  }

  return (
    <section className="settings">
      <Link to="/" className="back-link">← {t('common.backToCalendar')}</Link>
      <h1>
        <span className="cal-dot big" style={{ background: calendar.color }} />
        {calendar.name}
        {calendar.isMain && <span className="type-badge">{t('settings.mainBadge')}</span>}
      </h1>

      {message && (
        <p className={message.type === 'ok' ? 'notice' : 'form-error'} role="status">
          {message.text}
        </p>
      )}

      {isOwner && (
        <div className="settings-card">
          <h2>{t('settings.calendarSection')}</h2>
          <form className="form" onSubmit={onSave} noValidate>
            <label className="field">
              <span>{t('settings.name')}</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={50} />
            </label>
            <label className="field">
              <span>{t('settings.description')}</span>
              <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} maxLength={300} />
            </label>
            <label className="field color-field">
              <span>{t('settings.defaultColor')}</span>
              <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
            </label>
            <div className="modal-actions">
              {!calendar.isMain && <button type="button" className="btn btn-danger" onClick={onDelete}>{t('settings.deleteCalendar')}</button>}
              <button type="submit" className="btn">{t('common.save')}</button>
            </div>
          </form>
        </div>
      )}

      {!isOwner && calendar.description && <p>{calendar.description}</p>}

      <div className="settings-card">
        <h2>{t('settings.onlyForMe')}</h2>
        <p className="muted">{t('settings.onlyForMeHint')}</p>
        <div className="my-settings">
          <label className="field color-field">
            <span>{t('settings.myEventColor')}</span>
            <input type="color" value={myColor} onChange={(e) => setMyColor(e.target.value)} />
          </label>
          {calendar.color !== calendar.calendarColor && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => run(() => updateMySettings(id, { color: null }), t('settings.colorReset'))}>
              {t('settings.useCalendarColor')}
            </button>
          )}
          {!calendar.isMyMain && (
            <label className="check">
              <input
                type="checkbox"
                checked={calendar.hidden}
                onChange={(e) => run(() => updateMySettings(id, { hidden: e.target.checked }), e.target.checked ? t('settings.hidden') : t('settings.shown'))}
              />
              {t('settings.hideFromView')}
            </label>
          )}
        </div>
      </div>

      <div className="settings-card">
        <h2>{t('settings.people', { count: members.length })}</h2>
        <ul className="member-list">
          {members.map((m) => (
            <li key={m.user._id}>
              <span className="cal-dot" style={{ background: m.color }} />
              <span className="member-name">
                {m.user.fullName || m.user.login}
                {m.user._id === user?._id && t('settings.you')}
                <span className="muted"> · {m.user.email}</span>
              </span>
              <span className="type-badge">{m.role === 'owner' ? t('settings.roleOwner') : t('settings.roleMember')}</span>
              {isOwner && m.role !== 'owner' && (
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => window.confirm(t('settings.removeConfirm', { name: m.user.login })) && run(() => removeMember(id, m.user._id), t('settings.removed', { name: m.user.login }))}
                >
                  {t('settings.remove')}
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
                aria-label={t('settings.inviteEmailAria')}
              />
              <button type="submit" className="btn" disabled={!inviteEmail.trim()}>{t('settings.invite')}</button>
            </form>
            {invitations.length > 0 && (
              <>
                <h3>{t('settings.waiting')}</h3>
                <ul className="member-list">
                  {invitations.map((inv) => (
                    <li key={inv._id}>
                      <span className="member-name">{inv.email}</span>
                      <span className="muted">{t('settings.until', { date: new Date(inv.expiresAt).toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-GB') })}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="muted small">
              {t('settings.membersHint')}
            </p>
          </>
        )}

        {!isOwner && (
          <button type="button" className="btn btn-danger" onClick={onLeave}>{t('settings.leaveCalendar')}</button>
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