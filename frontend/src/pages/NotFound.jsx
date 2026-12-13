import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/LanguageContext';


function NotFound() {
  const { t } = useI18n();

  return (
    <section className="empty-page">
      <h1>404</h1>
      <p>{t('notFound.text')}</p>
      <Link to="/" className="btn">{t('common.backToCalendar')}</Link>
    </section>
  );
}


export default NotFound;