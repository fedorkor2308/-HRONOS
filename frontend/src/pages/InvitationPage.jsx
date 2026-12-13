import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getInvitation, acceptInvitation, declineInvitation } from '../api/invitations';
import { errorText } from '../api/client';
import { fetchCalendars } from '../store/calendarsSlice';
import { useI18n } from '../i18n/LanguageContext';
import './CalendarSettings.css';


function InvitationPage() {
  const { token } = useParams();   // from the email link: /invitations/<token>
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { t } = useI18n();
  const { token: authToken, user } = useSelector((state) => state.auth);
  const [invitation, setInvitation] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {   // public call: works before login, so we can show who invited you to what
    getInvitation(token)
      .then(setInvitation)
      .catch((err) => setError(errorText(err)));
  }, [token]);

  const answer = async (accept) => {
    setBusy(true);
    try {
      const result = accept ? await acceptInvitation(token) : await declineInvitation(token);
      dispatch(fetchCalendars());
      navigate('/', {
        state: { notice: accept ? t('invite.joined', { name: result.calendar.name }) : t('invite.declined') },
      });
    }
    catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  if (!invitation) {
    return (
      <section className="invite-card">
        {error ? <p className="form-error">{error}</p> : <p>{t('common.loading')}</p>}
        <Link to="/">{t('common.goToChronos')}</Link>
      </section>
    );
  }

  const wrongAccount = user && user.email !== invitation.email;

  return (
    <section className="invite-card">
      <span className="cal-dot big" style={{ background: invitation.calendar.color }} />
      <h1>{invitation.calendar.name}</h1>
      <p>
        {t('invite.invitedText', { inviter: invitation.invitedBy, email: invitation.email })}
      </p>

      {invitation.status !== 'pending' && <p className="muted">{t('invite.alreadyStatus', { status: invitation.status })}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {invitation.status === 'pending' && !authToken && (
        <>
          <p className="muted">{t('invite.loginHint', { email: invitation.email })}</p>
          <div className="modal-actions">
            {/* state.from brings the user back here after login/register (see RequireAuth and Login) */}
            <Link to="/login" state={{ from: location.pathname }} className="btn btn-ghost">{t('nav.login')}</Link>
            <Link to="/register" state={{ from: location.pathname }} className="btn">{t('nav.signup')}</Link>
          </div>
        </>
      )}

      {invitation.status === 'pending' && authToken && (
        wrongAccount ? (
          <p className="form-error">
            {t('invite.wrongAccount', { current: user.email, expected: invitation.email })}
          </p>
        ) : (
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => answer(false)}>{t('invite.decline')}</button>
            <button type="button" className="btn" disabled={busy} onClick={() => answer(true)}>{t('invite.accept')}</button>
          </div>
        )
      )}
    </section>
  );
}


export default InvitationPage;

// this page is NOT inside RequireAuth: someone without an account must still see what they were invited to
// accepting needs login, and the backend only accepts it from the account with the invited email