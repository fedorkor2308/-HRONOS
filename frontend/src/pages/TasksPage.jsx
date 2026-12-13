import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { getMyTasks, getEventTags, createEvent, updateEvent } from '../api/events';
import { errorText } from '../api/client';
import { fetchCalendars, realCalendars } from '../store/calendarsSlice';
import { allDayDate, allDayIso, addDays, formatEventTime } from '../utils/dates';
import { normalizeTag } from '../utils/tags';
import EventPreview from '../components/EventPreview';
import './CalendarPage.css';


const STATUS_TABS = [
  ['todo', 'Active'],
  ['done', 'Completed'],
  ['all', 'All'],
];


function isOverdue(task) {
  if (task.done) return false;
  if (task.allDay) {
    const endDay = task.end ? allDayDate(task.end) : addDays(allDayDate(task.start), 1);
    return endDay <= dayjs().format('YYYY-MM-DD');
  }
  return new Date(task.end || task.start) < new Date();
}


function TasksPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { items } = useSelector((state) => state.calendars);
  const calendars = realCalendars(items);

  const [status, setStatus] = useState('todo');
  const [priority, setPriority] = useState('');
  const [calendarFilter, setCalendarFilter] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [tag, setTag] = useState('');
  const [availableTags, setAvailableTags] = useState([]);
  const [mine, setMine] = useState(false);

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(() => dayjs().format('YYYY-MM-DD'));
  const [newPriority, setNewPriority] = useState('medium');
  const [newTag, setNewTag] = useState('');
  const [newCalendar, setNewCalendar] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!items.length) dispatch(fetchCalendars());
  }, [items.length, dispatch]);

  useEffect(() => {
    if (calendars.length && !newCalendar) {
      setNewCalendar(calendars.find((c) => c.isMyMain)?._id || calendars[0]._id);
    }
  }, [calendars, newCalendar]);

  useEffect(() => {
    const timer = setTimeout(() => setTag(normalizeTag(tagInput)), 300);
    return () => clearTimeout(timer);
  }, [tagInput]);

  useEffect(() => {
    getEventTags().then(setAvailableTags).catch(() => {});
  }, [refreshKey]);

  useEffect(() => {
    const params = { status };
    if (priority) params.priority = priority;
    if (calendarFilter) params.calendar = calendarFilter;
    if (tag) params.tag = tag;
    if (mine) params.mine = 'true';

    let active = true;
    setLoading(true);
    getMyTasks(params)
      .then((data) => {
        if (!active) return;
        setError('');
        setTasks(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(errorText(err));
        setLoading(false);
      });
    return () => { active = false; };
  }, [status, priority, calendarFilter, tag, mine, refreshKey]);

  const reload = () => setRefreshKey((n) => n + 1);

  const onQuickAdd = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDate || !newCalendar) return;
    setCreating(true);
    setError('');
    try {
      const body = {
        type: 'task',
        title: newTitle.trim(),
        calendar: newCalendar,
        allDay: true,
        start: allDayIso(newDate),
        end: allDayIso(addDays(newDate, 1)),
        priority: newPriority,
      };
      const cleanTag = normalizeTag(newTag);
      if (cleanTag) body.tag = cleanTag;
      if (user?.emailNotifications !== false && user?.defaultNotifyBefore !== null && user?.defaultNotifyBefore !== undefined) {
        body.notifyBefore = user.defaultNotifyBefore;
      }
      await createEvent(body);
      setNewTitle('');
      setNewTag('');
      reload();
    }
    catch (err) {
      setError(errorText(err));
    }
    finally {
      setCreating(false);
    }
  };

  const toggleDone = async (e, task) => {
    e.stopPropagation();
    try {
      await updateEvent(task._id, { done: !task.done });
      reload();
    }
    catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <section className="tasks-page">
      <div className="tasks-head">
        <h1>My tasks</h1>
        <Link to="/events/new?type=task" className="btn">+ New task</Link>
      </div>

      {calendars.length > 0 && (
        <form className="tasks-quick" onSubmit={onQuickAdd} noValidate>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Quick add a task..."
            maxLength={100}
            aria-label="New task title"
          />
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            aria-label="Due date"
          />
          <select value={newPriority} onChange={(e) => setNewPriority(e.target.value)} aria-label="Priority">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <select value={newCalendar} onChange={(e) => setNewCalendar(e.target.value)} aria-label="Calendar">
            {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <input
            type="text"
            className="tasks-quick-tag"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder="Tag"
            maxLength={30}
            aria-label="New task tag"
          />
          <button type="submit" className="btn" disabled={creating || !newTitle.trim()}>
            {creating ? 'Adding...' : 'Add'}
          </button>
        </form>
      )}

      <div className="tasks-filters">
        <div className="segmented" role="group" aria-label="Task status">
          {STATUS_TABS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={status === value ? 'active' : ''}
              onClick={() => setStatus(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
          <option value="">All priorities</option>
          <option value="high">High priority</option>
          <option value="medium">Medium priority</option>
          <option value="low">Low priority</option>
        </select>

        <select value={calendarFilter} onChange={(e) => setCalendarFilter(e.target.value)} aria-label="Filter by calendar">
          <option value="">All calendars</option>
          {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>

        <input
          type="text"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          placeholder="Tag..."
          maxLength={30}
          aria-label="Filter by tag"
        />

        <label className="check">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Only mine
        </label>
      </div>

      {availableTags.length > 0 && (
        <div className="tag-chips tasks-tag-chips" role="group" aria-label="Filter tasks by tag">
          <button
            type="button"
            className={`tag-chip${!tag ? ' active' : ''}`}
            onClick={() => { setTagInput(''); setTag(''); }}
          >
            All tags
          </button>
          {availableTags.map((t) => (
            <button
              key={t}
              type="button"
              className={`tag-chip${tag === t ? ' active' : ''}`}
              onClick={() => {
                const next = tag === t ? '' : t;
                setTagInput(next);
                setTag(next);
              }}
            >
              #{t}
            </button>
          ))}
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="tasks-card">
        {loading && <p className="muted agenda-empty">Loading...</p>}
        {!loading && tasks.length === 0 && (
          <p className="muted agenda-empty">No tasks match the current filters.</p>
        )}
        {!loading && tasks.length > 0 && (
          <ul className="task-list">
            {tasks.map((task) => {
              const overdue = isOverdue(task);
              return (
                <li key={task._id} className={`task-row${task.done ? ' is-done' : ''}`}>
                  <input
                    type="checkbox"
                    checked={!!task.done}
                    disabled={!task.canEdit}
                    onChange={(e) => toggleDone(e, task)}
                    aria-label={`Mark "${task.title}" as done`}
                  />
                  <div
                    className="task-main"
                    role="button"
                    tabIndex={0}
                    onClick={() => setPreview(task)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPreview(task); } }}
                  >
                    <div className="task-title-line">
                      <span className="task-title">{task.title}</span>
                      <span className={`priority-badge priority-${task.priority}`}>{task.priority}</span>
                      {overdue && <span className="overdue-badge">Overdue</span>}
                      {task.tag && (
                        <button
                          type="button"
                          className="tag tag-btn"
                          onClick={(e) => { e.stopPropagation(); setTagInput(task.tag); setTag(task.tag); }}
                          title={`Filter by #${task.tag}`}
                        >
                          #{task.tag}
                        </button>
                      )}
                    </div>
                    <div className="task-sub">
                      <span className={overdue ? 'task-due-overdue' : 'muted'}>{formatEventTime(task)}</span>
                      {task.calendarName && (
                        <span className="muted">
                          {' · '}
                          <span className="cal-dot" style={{ background: task.color }} />
                          {task.calendarName}
                        </span>
                      )}
                    </div>
                  </div>
                  {task.canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-compact"
                      onClick={() => navigate(`/events/${task._id}/edit`)}
                    >
                      Edit
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {preview && (
        <EventPreview
          event={preview}
          onClose={() => setPreview(null)}
          onPickTag={(t) => { setTagInput(t); setTag(t); setPreview(null); }}
          onChanged={() => { setPreview(null); reload(); }}
        />
      )}
    </section>
  );
}


export default TasksPage;
