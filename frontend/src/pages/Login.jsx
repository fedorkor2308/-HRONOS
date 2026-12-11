import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { loginUser, clearAuthError } from '../store/authSlice';
import { resendVerification } from '../api/auth';
import { errorText } from '../api/client';


function Login() {
  const dispatch = useDispatch();
  const location = useLocation();
  const { token, status, error, unverifiedEmail } = useSelector((state) => state.auth);
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [resending, setResending] = useState(false);
  const [resendInfo, setResendInfo] = useState(null);

  useEffect(() => {   // don't show an old error from the register page
    dispatch(clearAuthError());
  }, [dispatch]);

  if (token) {   // logged in (also right after a successful login) -> go where the user wanted to go
    return <Navigate to={location.state?.from || '/'} replace />;
  }

  // one handler for all inputs: the input's name attribute says which field to update
  const onChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setResendInfo(null);
  };

  const onSubmit = (e) => {
    e.preventDefault();   // stop the browser from reloading the page on submit
    setResendInfo(null);
    dispatch(loginUser(form));
  };

  const onResend = async () => {
    setResending(true);
    setResendInfo(null);
    try {
      const data = await resendVerification(unverifiedEmail);
      setResendInfo({
        type: data.emailSent ? 'ok' : 'error',
        text: data.emailSent ? `Confirmation email sent to ${unverifiedEmail}.` : 'Could not send email. Please try again later.',
      });
    }
    catch (err) {
      setResendInfo({ type: 'error', text: errorText(err) });
    }
    finally {
      setResending(false);
    }
  };

  return (
    <section className="auth-card">
      <h1>Log in</h1>
      <form onSubmit={onSubmit} className="form" noValidate>
        <label className="field">
          <span>Login or email</span>
          <input name="identifier" value={form.identifier} onChange={onChange} autoComplete="username" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input name="password" type="password" value={form.password} onChange={onChange} autoComplete="current-password" required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        {unverifiedEmail && (
          <button type="button" className="btn btn-ghost btn-full" onClick={onResend} disabled={resending}>
            {resending ? 'Sending...' : 'Resend confirmation email'}
          </button>
        )}
        {resendInfo && (
          <p className={resendInfo.type === 'ok' ? 'form-success' : 'form-error'} role="status">
            {resendInfo.text}
          </p>
        )}
        <button type="submit" className="btn btn-full" disabled={status === 'loading' || !form.identifier || !form.password}>
          {status === 'loading' ? 'Logging in...' : 'Log in'}
        </button>
      </form>
      <p className="auth-switch">
        No account? <Link to="/register" state={location.state}>Sign up</Link>
      </p>
    </section>
  );
}


export default Login;

// controlled inputs: value comes from state, onChange writes to state -> react always knows the current text
// noValidate turns off the browser's own popups, we show the backend's error text instead
// state={location.state} on the link keeps "from" (e.g. invitation link) when switching to sign up