import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getInvitation, acceptInvitation, declineInvitation } from '../api/invitations';
import { errorText } from '../api/client';
import { fetchCalendars } from '../store/calendarsSlice';
import './CalendarSettings.css';


function InvitationPage() {
  const { token } = useParams();   // from the email link: /invitations/<token>
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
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
        state: { notice: accept ? `You joined "${result.calendar.name}".` : 'Invitation declined.' },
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
        {error ? <p className="form-error">{error}</p> : <p>Loading...</p>}
        <Link to="/">Go to Chronos</Link>
      </section>
    );
  }

  const wrongAccount = user && user.email !== invitation.email;

  return (
    <section className="invite-card">
      <span className="cal-dot big" style={{ background: invitation.calendar.color }} />
      <h1>{invitation.calendar.name}</h1>
      <p>
        <b>{invitation.invitedBy}</b> invited <b>{invitation.email}</b> to share this calendar.
      </p>

      {invitation.status !== 'pending' && <p className="muted">This invitation was already {invitation.status}.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}

      {invitation.status === 'pending' && !authToken && (
        <>
          <p className="muted">Log in or create an account with {invitation.email} to answer.</p>
          <div className="modal-actions">
            {/* state.from brings the user back here after login/register (see RequireAuth and Login) */}
            <Link to="/login" state={{ from: location.pathname }} className="btn btn-ghost">Log in</Link>
            <Link to="/register" state={{ from: location.pathname }} className="btn">Sign up</Link>
          </div>
        </>
      )}

      {invitation.status === 'pending' && authToken && (
        wrongAccount ? (
          <p className="form-error">
            You are logged in as {user.email}. Log out and log in as {invitation.email} to accept.
          </p>
        ) : (
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => answer(false)}>Decline</button>
            <button type="button" className="btn" disabled={busy} onClick={() => answer(true)}>Accept</button>
          </div>
        )
      )}
    </section>
  );
}


export default InvitationPage;

// this page is NOT inside RequireAuth: someone without an account must still see what they were invited to
// accepting needs login, and the backend only accepts it from the account with the invited email