import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { updateNotifications } from '../store/authSlice';
import { useI18n } from '../i18n/LanguageContext';
import Modal from './Modal';
import '../pages/CalendarPage.css';


const DEFAULT_NOTIFY_KEYS = [
  ['', 'notify.defaultNone'],
  ['0', 'notify.atStart'],
  ['5', 'notify.5m'],
  ['15', 'notify.15m'],
  ['30', 'notify.30m'],
  ['60', 'notify.1h'],
  ['1440', 'notify.1d'],
];


function NotificationSettingsModal({ onClose }) {
  const dispatch = useDispatch();
  const { t } = useI18n();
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
    setError(result.payload || t('notify.saveError'));
    setSaving(false);
  };

  return (
    <Modal title={t('notify.modalTitle')} onClose={onClose}>
      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="check">
          <input
            type="checkbox"
            checked={emailNotifications}
            onChange={(e) => setEmailNotifications(e.target.checked)}
          />
          {t('notify.enableLabel')}
        </label>

        <p className="muted notify-hint">
          {emailNotifications
            ? t('notify.enabledHint', { email: user?.email || t('notify.yourEmail') })
            : t('notify.disabledHint')}
        </p>

        <label className="field">
          <span>{t('notify.defaultLabel')}</span>
          <select
            value={defaultNotifyBefore}
            onChange={(e) => setDefaultNotifyBefore(e.target.value)}
            disabled={!emailNotifications}
          >
            {DEFAULT_NOTIFY_KEYS.map(([value, key]) => (
              <option key={value} value={value}>{t(key)}</option>
            ))}
          </select>
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="btn" disabled={saving}>{saving ? t('common.saving') : t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}


export default NotificationSettingsModal;
