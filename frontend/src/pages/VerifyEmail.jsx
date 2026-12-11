import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { verifyEmail, resendVerification } from '../api/auth';
import { errorText } from '../api/client';


function VerifyEmail() {
  const { token } = useParams();
  const lastToken = useRef(null);
  const [state, setState] = useState('loading');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendInfo, setResendInfo] = useState(null);

  useEffect(() => {
    if (lastToken.current === token) return;
    lastToken.current = token;
    setState('loading');
    setMessage('');
    verifyEmail(token)
      .then((data) => {
        setState('success');
        setMessage(data.message || 'Email confirmed! You can now log in.');
      })
      .catch((err) => {
        setState('error');
        setMessage(errorText(err));
      });
  }, [token]);

  const onResend = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setResending(true);
    setResendInfo(null);
    try {
      const data = await resendVerification(email.trim());
      setResendInfo({
        type: data.emailSent ? 'ok' : 'error',
        text: data.emailSent ? 'Confirmation email sent. Please check your inbox.' : 'Could not send email. Please try again later.',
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
      <h1>Email confirmation</h1>
      {state === 'loading' && <p>Confirming your email...</p>}
      {state === 'success' && (
        <div className="form">
          <p className="form-success" role="status">{message}</p>
          <Link to="/login" className="btn btn-full verify-link">Log in</Link>
        </div>
      )}
      {state === 'error' && (
        <div className="form">
          <p className="form-error" role="alert">{message}</p>
          <form onSubmit={onResend} className="form" noValidate>
            <label className="field">
              <span>Need a new link? Enter your email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </label>
            {resendInfo && (
              <p className={resendInfo.type === 'ok' ? 'form-success' : 'form-error'} role="status">
                {resendInfo.text}
              </p>
            )}
            <button type="submit" className="btn btn-full" disabled={resending || !email.trim()}>
              {resending ? 'Sending...' : 'Resend confirmation email'}
            </button>
          </form>
          <p className="auth-switch">
            <Link to="/login">Back to login</Link>
          </p>
        </div>
      )}
    </section>
  );
}


export default VerifyEmail;
