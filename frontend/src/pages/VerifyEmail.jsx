import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { verifyEmail, resendVerification } from '../api/auth';
import { errorText } from '../api/client';
import { useI18n } from '../i18n/LanguageContext';


function VerifyEmail() {
  const { token } = useParams();
  const { t } = useI18n();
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
      .then(() => {
        setState('success');
        setMessage('');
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
        text: data.emailSent ? t('auth.resendInbox') : t('auth.emailFailed'),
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
      <h1>{t('auth.verifyTitle')}</h1>
      {state === 'loading' && <p>{t('auth.verifying')}</p>}
      {state === 'success' && (
        <div className="form">
          <p className="form-success" role="status">{t('auth.verifiedDefault')}</p>
          <Link to="/login" className="btn btn-full verify-link">{t('nav.login')}</Link>
        </div>
      )}
      {state === 'error' && (
        <div className="form">
          <p className="form-error" role="alert">{message}</p>
          <form onSubmit={onResend} className="form" noValidate>
            <label className="field">
              <span>{t('auth.needNewLink')}</span>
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
              {resending ? t('common.sending') : t('auth.resendEmail')}
            </button>
          </form>
          <p className="auth-switch">
            <Link to="/login">{t('auth.backToLogin')}</Link>
          </p>
        </div>
      )}
    </section>
  );
}


export default VerifyEmail;
