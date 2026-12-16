import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/uk';
import translations from './translations';


const LanguageContext = createContext(null);


function getInitialLang() {
  try {
    const saved = localStorage.getItem('lang');
    if (saved === 'en' || saved === 'uk') return saved;
  }
  catch {}
  return 'en';
}


function LanguageProvider({ children }) {
  const [lang, setLang] = useState(getInitialLang);

  useEffect(() => {
    dayjs.locale(lang);
    document.documentElement.lang = lang;
    try { localStorage.setItem('lang', lang); } catch {}
  }, [lang]);

  const t = useCallback((key, vars) => {
    const dict = translations[lang] || translations.en;
    let text = dict[key] ?? translations.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v ?? ''));
      }
    }
    return text;
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}


function useI18n() {
  return useContext(LanguageContext);
}


export { LanguageProvider, useI18n };
