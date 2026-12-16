import { useI18n } from '../i18n/LanguageContext';


// colored bookmark tabs on the edge of the notebook page: day / week / month / year / list
// replaces fullcalendar's own view buttons and the old "calendar | list" switch
// value: 'timeGridDay' | 'timeGridWeek' | 'dayGridMonth' | 'multiMonthYear' | 'agenda'
const TABS = [
  { value: 'timeGridDay', label: 'calendar.day', pencil: 'yellow' },
  { value: 'timeGridWeek', label: 'calendar.week', pencil: 'blue' },
  { value: 'dayGridMonth', label: 'calendar.month', pencil: 'green' },
  { value: 'multiMonthYear', label: 'calendar.year', pencil: 'violet' },
  { value: 'agenda', label: 'calendar.modeAgenda', pencil: 'orange' },
];


function ViewTabs({ value, onChange }) {
  const { t } = useI18n();
  return (
    <div className="view-tabs" role="group" aria-label={t('calendar.displayMode')}>
      {TABS.map((tab) => (
        <button
          key={tab.value}
          type="button"
          className={`view-tab tab-${tab.pencil}${value === tab.value ? ' active' : ''}`}
          aria-pressed={value === tab.value}   // screen readers: "Week, pressed"
          onClick={() => onChange(tab.value)}
        >
          {t(tab.label)}
        </button>
      ))}
    </div>
  );
}


export default ViewTabs;

// a group of toggle buttons (aria-pressed), not role="tablist": they switch how the same events are shown,
// and plain buttons work with Tab/Enter/Space without extra arrow-key handling