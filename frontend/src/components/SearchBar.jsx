import { useEffect, useState } from 'react';
import { getEvents } from '../api/events';
import { formatEventTime } from '../utils/dates';
import { useI18n } from '../i18n/LanguageContext';


function SearchBar({ onPick }) {
  const { lang, t } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {   // 1 letter would match almost everything
      setResults([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {   // debounce: search 300 ms after the user stops typing
      try {
        const data = await getEvents({ q });
        if (active) setResults(data);
      }
      catch { if (active) setResults([]); }
    }, 300);
    return () => { active = false; clearTimeout(timer); };   // a newer letter cancels the older search
  }, [query]);

  const pick = (event) => {
    onPick(event);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <input
        type="search"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={t('calendar.searchPlaceholder')}
        aria-label={t('calendar.searchAria')}
      />
      {open && query.trim().length >= 2 && (
        <ul className="search-results">
          {results.length === 0 && <li className="muted search-empty">{t('calendar.nothingFound')}</li>}
          {results.map((e) => (
            <li key={e._id}>
              <button type="button" onClick={() => pick(e)}>
                <span className="cal-dot" style={{ background: e.color }} />
                <span className="search-title">{e.title}</span>
                <span className="muted search-time">{formatEventTime(e, lang)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}


export default SearchBar;

// onBlur on the wrapper: closes the list when focus leaves the search box,
// but not when it moves to one of the result buttons (relatedTarget is inside the wrapper)