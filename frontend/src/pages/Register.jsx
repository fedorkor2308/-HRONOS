import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { registerUser, clearAuthError } from '../store/authSlice';
import { resendVerification } from '../api/auth';
import { errorText } from '../api/client';
import { COUNTRIES, guessCountry, browserTimezone } from '../utils/countries';


// checks in the browser before calling the api = instant feedback
// the backend checks everything again (never trust the client)
function validate(form) {
  if (!form.login || !form.email || !form.password || !form.password_confirmation) return 'Please fill in all required fields.';
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(form.login)) return 'Login: 3-30 characters, letters, numbers and _ only.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'Invalid email format.';
  if (form.password.length < 8 || form.password.length > 20) return 'Password must be between 8 and 20 characters long.';
  if (form.password !== form.password_confirmation) return 'Passwords do not match.';
  return '';
}


function Register() {
  const dispatch = useDispatch();
  const location = useLocation();
  const { token, status, error } = useSelector((state) => state.auth);
  const [localError, setLocalError] = useState('');
  const [sentInfo, setSentInfo] = useState(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState(null);
  const [form, setForm] = useState({
    login: '',
    email: '',
    fullName: '',
    password: '',
    password_confirmation: '',
    country: guessCountry(),   // for the holidays calendar, user can change it
  });

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  if (token) return <Navigate to={location.state?.from || '/'} replace />;

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    const problem = validate(form);
    setLocalError(problem);
    if (problem) return;
    const result = await dispatch(registerUser({ ...form, timezone: browserTimezone() }));   // timezone is taken silently from the browser
    if (registerUser.fulfilled.match(result)) {
      setSentInfo({
        email: result.payload.user.email,
        emailSent: result.payload.emailSent,
      });
    }
  };

  const onResend = async () => {
    setResending(true);
    setResendMessage(null);
    try {
      const data = await resendVerification(sentInfo.email);
      setSentInfo((prev) => ({ ...prev, emailSent: data.emailSent }));
      setResendMessage({ type: 'ok', text: data.emailSent ? 'Confirmation email sent again.' : 'Could not send email. Please try again later.' });
    }
    catch (err) {
      setResendMessage({ type: 'error', text: errorText(err) });
    }
    finally {
      setResending(false);
    }
  };

  if (sentInfo) {
    return (
      <section className="auth-card">
        <h1>Check your email</h1>
        <p className="form-success" role="status">
          Account created! We sent a confirmation link to <b>{sentInfo.email}</b>.
        </p>
        {!sentInfo.emailSent && (
          <p className="form-error" role="alert">
            We could not send the confirmation email right now. Try clicking resend below.
          </p>
        )}
        {resendMessage && (
          <p className={resendMessage.type === 'ok' ? 'form-success' : 'form-error'} role="status">
            {resendMessage.text}
          </p>
        )}
        <div className="form verify-actions">
          <button type="button" className="btn btn-ghost btn-full" onClick={onResend} disabled={resending}>
            {resending ? 'Sending...' : 'Resend confirmation email'}
          </button>
          <Link to="/login" state={location.state} className="btn btn-full verify-link">
            Go to login
          </Link>
        </div>
      </section>
    );
  }

  const shownError = localError || error;   // local check first, otherwise the backend's answer

  return (
    <section className="auth-card">
      <h1>Create account</h1>
      <form onSubmit={onSubmit} className="form" noValidate>
        <label className="field">
          <span>Login *</span>
          <input name="login" value={form.login} onChange={onChange} autoComplete="username" maxLength={30} />
        </label>
        <label className="field">
          <span>Email *</span>
          <input name="email" type="email" value={form.email} onChange={onChange} autoComplete="email" />
        </label>
        <label className="field">
          <span>Full name</span>
          <input name="fullName" value={form.fullName} onChange={onChange} autoComplete="name" maxLength={60} />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Password *</span>
            <input name="password" type="password" value={form.password} onChange={onChange} autoComplete="new-password" />
          </label>
          <label className="field">
            <span>Repeat password *</span>
            <input name="password_confirmation" type="password" value={form.password_confirmation} onChange={onChange} autoComplete="new-password" />
          </label>
        </div>
        <label className="field">
          <span>Country (for public holidays)</span>
          <select name="country" value={form.country} onChange={onChange}>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
        {shownError && <p className="form-error" role="alert">{shownError}</p>}
        <button type="submit" className="btn btn-full" disabled={status === 'loading'}>
          {status === 'loading' ? 'Creating...' : 'Sign up'}
        </button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login" state={location.state}>Log in</Link>
      </p>
    </section>
  );
}


export default Register;

// key={c.code} in the list: react needs a stable unique key to know which <option> is which between renders