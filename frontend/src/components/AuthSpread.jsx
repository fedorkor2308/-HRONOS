import { useI18n } from '../i18n/LanguageContext';
import { ClockDoodle, ArrowDoodle } from './Doodles';
import './AuthSpread.css';


// login and sign up = an open notebook on a spiral:
// the left page is the first page of the notebook (the name, what Chronos can do as a handwritten checklist),
// the right page is the form (children = the page's <section className="auth-card">)
// in the markup the form comes first, so Tab and screen readers start with it; css puts the cover on the left
// phones show one page: the name and the tagline above the form, without the checklist
function AuthSpread({ children }) {
  const { t } = useI18n();

  return (
    <div className="auth-spread">
      {children}
      <div className="auth-cover">
        <p className="auth-cover-logo">
          <ClockDoodle className="auth-cover-clock" />
          Chronos
        </p>
        <p className="auth-cover-tagline">{t('auth.coverTagline')}</p>

        <div className="auth-cover-more">
          <h2>{t('auth.coverListTitle')}</h2>
          <ul className="auth-todo">
            <li className="is-done">{t('auth.coverFeat1')}</li>
            <li className="is-done">
              <span className="auth-bang" aria-hidden="true">!</span>
              {t('auth.coverFeat2')}
            </li>
            <li className="is-done">{t('auth.coverFeat3')}</li>
            <li className="is-done">{t('auth.coverFeat4')}</li>
            <li>{t('auth.coverTodo')}</li>
          </ul>
          <p className="auth-start" aria-hidden="true">
            {t('auth.coverStart')}
            <ArrowDoodle className="auth-start-arrow" />
          </p>
        </div>
      </div>
    </div>
  );
}


export default AuthSpread;

// "start here ->" points at the form on the right page: it means nothing to a screen reader, so aria-hidden
// the ticks of the checklist are drawn by css (AuthSpread.css), the items are plain text
