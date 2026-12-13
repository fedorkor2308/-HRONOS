import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { updateNotifications } from '../store/authSlice';
import Modal from './Modal';
import '../pages/CalendarPage.css';


const DEFAULT_NOTIFY_OPTIONS = [
  ['', 'No default email'],
  ['0', 'At start'],
  ['5', '5 minutes before'],
  ['15', '15 minutes before'],
  ['30', '30 minutes before'],
  ['60', '1 hour before'],
  ['1440', '1 day before'],
];


function NotificationSettingsModal({ onClose }) {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [emailNotifications, setEmailNotifications] = useState(user?.emailNotifications !== false);
  const [defaultNotifyBefore, setDefaultNotifyBefore] = useState(
    user?.defaultNotifyBefore === null || user?.defaultNotifyBefore === undefined ? '' : String(user.defaultNotifyBefore),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    const result = await dispatch(updateNotifications({
      emailNotifications,
      defaultNotifyBefore: defaultNotifyBefore === '' ? null : Number(defaultNotifyBefore),
    }));
    if (updateNotifications.fulfilled.match(result)) {
      onClose();
      return;
    }
    setError(result.payload || 'Could not save settings.');
    setSaving(false);
  };

  return (
    <Modal title="Email notifications" onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="check">
          <input
            type="checkbox"
            checked={emailNotifications}
            onChange={(e) => setEmailNotifications(e.target.checked)}
          />
          Enable email reminders for events
        </label>

        <p className="muted notify-hint">
          {emailNotifications
            ? `Reminders will be sent to ${user?.email || 'your email'}.`
            : 'Email reminders are paused. No reminder emails will be sent until you turn them back on.'}
        </p>

        <label className="field">
          <span>Default reminder for new events</span>
          <select
            value={defaultNotifyBefore}
            onChange={(e) => setDefaultNotifyBefore(e.target.value)}
            disabled={!emailNotifications}
          >
            {DEFAULT_NOTIFY_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}


export default NotificationSettingsModal;
