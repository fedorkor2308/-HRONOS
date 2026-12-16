import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logoutUser } from '../store/authSlice';
import { getInitialTheme, applyTheme } from '../utils/theme';
import { useI18n } from '../i18n/LanguageContext';
import NotificationSettingsModal from './NotificationSettingsModal';
import { ClockDoodle, MoonDoodle, SunDoodle, BellDoodle } from './Doodles';


function Header() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);
  const { lang, setLang, t } = useI18n();
  const [theme, setTheme] = useState(getInitialTheme);   // function, not getInitialTheme(): runs only on the first render
  const [notifyOpen, setNotifyOpen] = useState(false);

  useEffect(() => {   // every time the theme changes: update <html data-theme> and remember it
    applyTheme(theme);
  }, [theme]);

  const onLogout = async () => {
    await dispatch(logoutUser());   // waits for the thunk, then leaves the page
    navigate('/login');
  };

  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const themeLabel = theme === 'dark' ? t('header.themeToLight') : t('header.themeToDark');
  const notifyOff = user?.emailNotifications === false;

  return (
    <header className="header">
      <div className="header-left">
        {/* the name label on a school notebook cover */}
        <Link to="/" className="header-logo">
          <ClockDoodle className="header-logo-clock" />
          Chronos
        </Link>
        {token && (
          <nav className="header-links" aria-label={t('header.mainNav')}>
            <NavLink to="/" end className={({ isActive }) => `header-link${isActive ? ' active' : ''}`}>{t('nav.calendar')}</NavLink>
            <NavLink to="/tasks" className={({ isActive }) => `header-link${isActive ? ' active' : ''}`}>{t('nav.tasks')}</NavLink>
          </nav>
        )}
      </div>
      <nav className="header-nav">
        <div className="lang-switch" role="group" aria-label={t('header.language')}>
          <button type="button" className={lang === 'en' ? 'active' : ''} aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
          <span className="lang-sep" aria-hidden="true">/</span>
          <button type="button" className={lang === 'uk' ? 'active' : ''} aria-pressed={lang === 'uk'} onClick={() => setLang('uk')}>UA</button>
        </div>
        <button
          type="button"
          className="icon-btn theme-btn"
          onClick={() => setTheme(nextTheme)}
          aria-label={themeLabel}
          title={themeLabel}
        >
          {theme === 'dark' ? <SunDoodle /> : <MoonDoodle />}
        </button>
        {token ? (
          <>
            <button
              type="button"
              className="icon-btn theme-btn"
              onClick={() => setNotifyOpen(true)}
              aria-label={notifyOff ? `${t('header.notifications')}. ${t('header.notificationsOff')}` : t('header.notifications')}
              title={notifyOff ? t('header.notificationsOff') : t('header.notifications')}
            >
              <BellDoodle off={notifyOff} />
            </button>
            <span className="header-user">{user ? user.login : '...'}</span>
            <button type="button" className="btn btn-ghost" onClick={onLogout}>{t('nav.logout')}</button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-ghost">{t('nav.login')}</Link>
            <Link to="/register" className="btn">{t('nav.signup')}</Link>
          </>
        )}
      </nav>
      {token && notifyOpen && <NotificationSettingsModal onClose={() => setNotifyOpen(false)} />}
    </header>
  );
}


export default Header;

// <>...</> = fragment: groups elements without adding an extra div to the page
// token decides which buttons are shown; user can still be null for a moment after reload (fetchMe is loading)
// the theme button is shown to everyone, also on the login page