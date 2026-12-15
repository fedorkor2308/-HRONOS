import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { getMyTasks, getEventTags, createEvent, updateEvent } from '../api/events';
import { errorText } from '../api/client';
import { fetchCalendars, realCalendars } from '../store/calendarsSlice';
import { allDayDate, allDayIso, addDays, formatEventTime } from '../utils/dates';
import { normalizeTag } from '../utils/tags';
import { useI18n } from '../i18n/LanguageContext';
import EventPreview from '../components/EventPreview';
import './CalendarPage.css';


const STATUS_TABS = [
  ['todo', 'tasks.statusActive'],
  ['done', 'tasks.statusCompleted'],
  ['all', 'tasks.statusAll'],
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
  const { lang, t } = useI18n();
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
        <h1>{t('tasks.title')}</h1>
        <Link to="/events/new?type=task" className="btn">{t('tasks.newTask')}</Link>
      </div>

      {calendars.length > 0 && (
        <form className="tasks-quick" onSubmit={onQuickAdd} noValidate>
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={t('tasks.quickPlaceholder')}
            maxLength={100}
            aria-label={t('tasks.newTitleAria')}
          />
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            aria-label={t('tasks.dueDateAria')}
          />
          <select value={newPriority} onChange={(e) => setNewPriority(e.target.value)} aria-label={t('tasks.priorityAria')}>
            <option value="low">{t('priority.low')}</option>
            <option value="medium">{t('priority.medium')}</option>
            <option value="high">{t('priority.high')}</option>
          </select>
          <select value={newCalendar} onChange={(e) => setNewCalendar(e.target.value)} aria-label={t('tasks.calendarAria')}>
            {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
          </select>
          <input
            type="text"
            className="tasks-quick-tag"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            placeholder={t('tasks.tagPlaceholder')}
            maxLength={30}
            aria-label={t('tasks.newTagAria')}
          />
          <button type="submit" className="btn" disabled={creating || !newTitle.trim()}>
            {creating ? t('common.adding') : t('common.add')}
          </button>
        </form>
      )}

      <div className="tasks-filters">
        <div className="segmented" role="group" aria-label={t('tasks.statusAria')}>
          {STATUS_TABS.map(([value, labelKey]) => (
            <button
              key={value}
              type="button"
              className={status === value ? 'active' : ''}
              aria-pressed={status === value}
              onClick={() => setStatus(value)}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>

        <select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label={t('tasks.priorityAria')}>
          <option value="">{t('tasks.allPriorities')}</option>
          <option value="high">{t('priority.highLong')}</option>
          <option value="medium">{t('priority.mediumLong')}</option>
          <option value="low">{t('priority.lowLong')}</option>
        </select>

        <select value={calendarFilter} onChange={(e) => setCalendarFilter(e.target.value)} aria-label={t('tasks.calendarAria')}>
          <option value="">{t('tasks.allCalendars')}</option>
          {calendars.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>

        <input
          type="text"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          placeholder={t('tasks.filterTagPlaceholder')}
          maxLength={30}
          aria-label={t('tasks.filterTagAria')}
        />

        <label className="check">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          {t('tasks.onlyMine')}
        </label>
      </div>

      {availableTags.length > 0 && (
        <div className="tag-chips tasks-tag-chips" role="group" aria-label={t('tasks.filterTagAria')}>
          <button
            type="button"
            className={`tag-chip${!tag ? ' active' : ''}`}
            onClick={() => { setTagInput(''); setTag(''); }}
          >
            {t('tasks.allTags')}
          </button>
          {availableTags.map((tagVal) => (
            <button
              key={tagVal}
              type="button"
              className={`tag-chip${tag === tagVal ? ' active' : ''}`}
              onClick={() => {
                const next = tag === tagVal ? '' : tagVal;
                setTagInput(next);
                setTag(next);
              }}
            >
              #{tagVal}
            </button>
          ))}
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="tasks-card">
        {loading && <p className="muted agenda-empty">{t('common.loading')}</p>}
        {!loading && tasks.length === 0 && (
          <p className="muted agenda-empty">{t('tasks.empty')}</p>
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
                    aria-label={t('agenda.markDone', { title: task.title })}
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
                      <span className={`priority-badge priority-${task.priority}`}>{t(`priority.${task.priority}`)}</span>
                      {overdue && <span className="overdue-badge">{t('tasks.overdue')}</span>}
                      {task.tag && (
                        <button
                          type="button"
                          className="tag tag-btn"
                          onClick={(e) => { e.stopPropagation(); setTagInput(task.tag); setTag(task.tag); }}
                          title={t('agenda.filterBy', { tag: task.tag })}
                        >
                          #{task.tag}
                        </button>
                      )}
                    </div>
                    <div className="task-sub">
                      <span className={overdue ? 'task-due-overdue' : 'muted'}>{formatEventTime(task, lang)}</span>
                      {task.calendarName && (
                        <span className="muted">
                          {' · '}
                          <span className="cal-dot" style={{ '--dot': task.color }} />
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
                      {t('common.edit')}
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
          onPickTag={(tagVal) => { setTagInput(tagVal); setTag(tagVal); setPreview(null); }}
          onChanged={() => { setPreview(null); reload(); }}
        />
      )}
    </section>
  );
}


export default TasksPage;
