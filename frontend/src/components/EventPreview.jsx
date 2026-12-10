import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { getEvent, updateEvent, deleteEvent } from '../api/events';
import { errorText } from '../api/client';
import { formatEventTime } from '../utils/dates';
import Modal from './Modal';


const TYPE_NAMES = { arrangement: 'Arrangement', reminder: 'Reminder', task: 'Task', holiday: 'Public holiday' };


function EventPreview({ event, onClose, onChanged }) {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [full, setFull] = useState(event);   // starts with what the calendar already has, then the fresh copy
  const [error, setError] = useState('');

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
      setFull(await updateEvent(full._id, { done: !full.done }));
      onChanged();
    }
    catch (err) { setError(errorText(err)); }
  };

  return (
    <Modal title={full.title} onClose={onClose}>
      <div className="preview">
        <p>
          <span className="cal-dot" style={{ background: full.color }} />
          <span className={`type-badge type-${full.type}`}>{TYPE_NAMES[full.type]}</span>
          {full.tag && <span className="tag">#{full.tag}</span>}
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
          </p>
        )}
        {full.description && <p className="preview-desc">{full.description}</p>}
        {full.creator && <p className="muted">Created by {full.creator.fullName || full.creator.login}</p>}

        {error && <p className="form-error" role="alert">{error}</p>}

        {full.canEdit && (
          <div className="modal-actions">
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