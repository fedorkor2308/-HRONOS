import { useI18n } from '../i18n/LanguageContext';


// how one event is drawn inside FullCalendar (its eventContent option): a note in the planner
// - every event: hatched with a colored pencil in its calendar color (--ev-color), text in graphite
// - task: a drawn checkbox, done = ticked and crossed out by hand
// - reminder: "!" in a circle
// - holiday: circled in red pencil
// only drawing: clicks, drag & drop and the preview are still handled by FullCalendar in CalendarPage
function NotebookEvent({ arg }) {
  const { t } = useI18n();
  const raw = arg.event.extendedProps.raw;

  // the "ghost" fullcalendar draws while the user clicks/drags over empty slots (selectMirror)
  // is not a backend event: no raw object, so only the selected time is shown
  if (!raw) {
    return (
      <div className="nb-event nb-mirror">
        {arg.timeText && <span className="nb-time">{arg.timeText}</span>}
      </div>
    );
  }

  const { type } = raw;
  const done = type === 'task' && raw.done;

  // the drawings are aria-hidden, so screen readers get the same information as words: "Task, done: Buy milk"
  const status = [t(`type.${type}`), done ? t('preview.done') : null].filter(Boolean).join(', ');

  return (
    <div
      className={`nb-event nb-${type}${done ? ' is-done' : ''}`}
      style={{ '--ev-color': raw.color }}   // the color the backend computed (member color or calendar color)
    >
      <span className="visually-hidden">{status}: </span>
      {arg.timeText && <span className="nb-time">{arg.timeText}</span>}
      {type === 'task' && <span className="nb-check" aria-hidden="true" />}
      {type === 'reminder' && <span className="nb-alert" aria-hidden="true">!</span>}
      <span className="nb-title">{arg.event.title}</span>
    </div>
  );
}


export default NotebookEvent;

// arg comes from FullCalendar: arg.event (title, extendedProps.raw = the backend object), arg.timeText ("09:00 - 10:30")
// style={{ '--ev-color': ... }} sets a css variable on this element; the hatching in notebook-calendar.css reads it