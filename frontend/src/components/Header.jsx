import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logoutUser } from '../store/authSlice';
import { getInitialTheme, applyTheme } from '../utils/theme';


function Header() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { token, user } = useSelector((state) => state.auth);
  const [theme, setTheme] = useState(getInitialTheme);   // function, not getInitialTheme(): runs only on the first render

  useEffect(() => {   // every time the theme changes: update <html data-theme> and remember it
    applyTheme(theme);
  }, [theme]);

  const onLogout = async () => {
    await dispatch(logoutUser());   // waits for the thunk, then leaves the page
    navigate('/login');
  };

  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <header className="header">
      <Link to="/" className="header-logo">Chronos</Link>
      <nav className="header-nav">
        <button
          type="button"
          className="icon-btn theme-btn"
          onClick={() => setTheme(nextTheme)}
          aria-label={`Switch to ${nextTheme} theme`}
          title={`Switch to ${nextTheme} theme`}
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        {token ? (
          <>
            <span className="header-user">{user ? user.login : '...'}</span>
            <button type="button" className="btn btn-ghost" onClick={onLogout}>Log out</button>
          </>
        ) : (
          <>
            <Link to="/login" className="btn btn-ghost">Log in</Link>
            <Link to="/register" className="btn">Sign up</Link>
          </>
        )}
      </nav>
    </header>
  );
}


export default Header;

// <>...</> = fragment: groups elements without adding an extra div to the page
// token decides which buttons are shown; user can still be null for a moment after reload (fetchMe is loading)
// the theme button is shown to everyone, also on the login page