import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logoutUser } from '../store/authSlice';
import { getInitialTheme, applyTheme } from '../utils/theme';
import { useI18n } from '../i18n/LanguageContext';
import NotificationSettingsModal from './NotificationSettingsModal';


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

  return (
    <header className="header">
      <div className="header-left">
        <Link to="/" className="header-logo">Chronos</Link>
        {token && (
          <nav className="header-links" aria-label="Main views">
            <NavLink to="/" end className={({ isActive }) => `header-link${isActive ? ' active' : ''}`}>{t('nav.calendar')}</NavLink>
            <NavLink to="/tasks" className={({ isActive }) => `header-link${isActive ? ' active' : ''}`}>{t('nav.tasks')}</NavLink>
          </nav>
        )}
      </div>
      <nav className="header-nav">
        <div className="lang-switch" role="group" aria-label={t('header.language')}>
          <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>EN</button>
          <button type="button" className={lang === 'uk' ? 'active' : ''} onClick={() => setLang('uk')}>UA</button>
        </div>
        <button
          type="button"
          className="icon-btn theme-btn"
          onClick={() => setTheme(nextTheme)}
          aria-label={themeLabel}
          title={themeLabel}
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        {token ? (
          <>
            <button
              type="button"
              className={`icon-btn theme-btn${user?.emailNotifications === false ? ' notify-off' : ''}`}
              onClick={() => setNotifyOpen(true)}
              aria-label={t('header.notifications')}
              title={user?.emailNotifications === false ? t('header.notificationsOff') : t('header.notifications')}
            >
              {user?.emailNotifications === false ? '🔕' : '🔔'}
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