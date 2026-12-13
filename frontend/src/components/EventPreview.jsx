import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { getEvent, updateEvent, deleteEvent, shareEvent, unshareEvent, emailSharedEvent } from '../api/events';
import { errorText } from '../api/client';
import { formatEventTime } from '../utils/dates';
import Modal from './Modal';
import EventChat from './EventChat';


const TYPE_NAMES = { arrangement: 'Arrangement', reminder: 'Reminder', task: 'Task', holiday: 'Public holiday' };


function EventPreview({ event, onClose, onPickTag, onChanged }) {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [full, setFull] = useState(event);   // starts with what the calendar already has, then the fresh copy
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [shareNotice, setShareNotice] = useState(null);

  useEffect(() => {   // load the latest version + canEdit from the api (holidays are not in the db)
    if (event.type === 'holiday') return;
    let active = true;   // if the modal closes before the answer arrives, don't set state on an unmounted component
    getEvent(event._id)
      .then((data) => { if (active) setFull(data); })
      .catch((err) => { if (active) setError(errorText(err)); });
    return () => { active = false; };
  }, [event]);

  const onDelete = async () => {
    if (!window.confirm(`Delete "${full.title}"?`)) return;
    try {
      await deleteEvent(full._id);
      onChanged();
    }
    catch (err) { setError(errorText(err)); }
  };

  const toggleDone = async () => {
    try {
      const updated = await updateEvent(full._id, { done: !full.done });
      setFull((prev) => ({ ...prev, ...updated }));
      onChanged();
    }
    catch (err) { setError(errorText(err)); }
  };

  const shareUrl = full.shareToken ? `${window.location.origin}/events/shared/${full.shareToken}` : '';

  const onShareClick = async () => {
    setError('');
    setShareNotice(null);
    if (full.shareToken) {
      setShareOpen((open) => !open);
      return;
    }
    setShareBusy(true);
    try {
      const data = await shareEvent(full._id);
      setFull((prev) => ({ ...prev, shareToken: data.shareToken }));
      setShareOpen(true);
    }
    catch (err) { setError(errorText(err)); }
    finally { setShareBusy(false); }
  };

  const onCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
    catch {
      setShareNotice({ type: 'error', text: 'Could not copy automatically. Copy the link from the field.' });
    }
  };

  const onSendEmail = async (e) => {
    e.preventDefault();
    const target = shareEmail.trim();
    if (!target) return;
    setShareBusy(true);
    setShareNotice(null);
    try {
      const data = await emailSharedEvent(full._id, target);
      setFull((prev) => ({ ...prev, shareToken: data.shareToken }));
      setShareEmail('');
      setShareNotice({
        type: data.emailSent ? 'ok' : 'error',
        text: data.emailSent ? `Link sent to ${target}.` : 'Could not send email. Please try again later.',
      });
    }
    catch (err) {
      setShareNotice({ type: 'error', text: errorText(err) });
    }
    finally {
      setShareBusy(false);
    }
  };

  const onUnshare = async () => {
    setShareBusy(true);
    setError('');
    setShareNotice(null);
    try {
      await unshareEvent(full._id);
      const refreshed = await getEvent(full._id);
      setFull(refreshed);
      setShareOpen(false);
    }
    catch (err) { setError(errorText(err)); }
    finally { setShareBusy(false); }
  };

  return (
    <Modal title={full.title} onClose={onClose}>
      <div className="preview">
        <p>
          <span className="cal-dot" style={{ background: full.color }} />
          <span className={`type-badge type-${full.type}`}>{TYPE_NAMES[full.type]}</span>
          {full.tag && (
            onPickTag ? (
              <button type="button" className="tag tag-btn" onClick={() => onPickTag(full.tag)} title={`Filter by #${full.tag}`}>
                #{full.tag}
              </button>
            ) : (
              <span className="tag">#{full.tag}</span>
            )
          )}
        </p>
        <p className="preview-time">{formatEventTime(full)}</p>

        {full.location && <p><b>Where:</b> {full.location}</p>}
        {full.invitees?.length > 0 && <p><b>Invited:</b> {full.invitees.join(', ')}</p>}
        {full.type === 'task' && (
          <p>
            <b>Priority:</b> {full.priority}
            {' · '}
            {full.canEdit ? (
              <label><input type="checkbox" checked={!!full.done} onChange={toggleDone} /> done</label>
            ) : (full.done ? 'done' : 'not done')}
          </p>
        )}
        {full.notifyAt && full.creator?._id === user?._id && (   // reminders go to the creator, so only the creator sees this line
          <p>
            <b>Email reminder:</b> {formatEventTime({ start: full.notifyAt })}
            {full.notifiedAt && <span className="muted"> (sent)</span>}
            {!full.notifiedAt && user?.emailNotifications === false && <span className="muted"> (paused in settings)</span>}
          </p>
        )}
        {full.description && <p className="preview-desc">{full.description}</p>}
        {full.creator && <p className="muted">Created by {full.creator.fullName || full.creator.login}</p>}

        {error && <p className="form-error" role="alert">{error}</p>}

        {full.canEdit && shareOpen && full.shareToken && (
          <div className="share-box">
            <div className="share-row">
              <input type="text" value={shareUrl} readOnly aria-label="Share link" onFocus={(e) => e.target.select()} />
              <button type="button" className="btn btn-ghost" onClick={onCopyLink}>
                {copied ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <form className="share-row" onSubmit={onSendEmail} noValidate>
              <input
                type="email"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="friend@mail.com"
                aria-label="Send share link by email"
              />
              <button type="submit" className="btn" disabled={shareBusy || !shareEmail.trim()}>
                Send
              </button>
            </form>
            {shareNotice && (
              <p className={shareNotice.type === 'ok' ? 'form-success' : 'form-error'} role="status">
                {shareNotice.text}
              </p>
            )}
            <button type="button" className="btn btn-ghost btn-small" onClick={onUnshare} disabled={shareBusy}>
              Stop sharing
            </button>
          </div>
        )}

        {full.type !== 'holiday' && (full.isShared || full.shareToken) && (
          <EventChat eventId={full._id} />
        )}

        {full.canEdit && (
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onShareClick} disabled={shareBusy}>
              {full.shareToken ? (shareOpen ? 'Hide link' : 'Share link') : 'Share'}
            </button>
            <button type="button" className="btn btn-danger" onClick={onDelete}>Delete</button>
            <button type="button" className="btn" onClick={() => navigate(`/events/${full._id}/edit`)}>Edit</button>
          </div>
        )}
      </div>
    </Modal>
  );
}


export default EventPreview;

// canEdit comes from the backend (GET /events/:id): creator or calendar owner (decisions.md, 3)
// the buttons are hidden for others, but the backend checks again anyway (403), the UI is only a convenience