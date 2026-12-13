import { useEffect } from 'react';
import { useI18n } from '../i18n/LanguageContext';


function Modal({ title, onClose, children }) {
  const { t } = useI18n();
  useEffect(() => {   // Esc closes the modal
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}


export default Modal;

// click on the dark overlay closes the modal; stopPropagation on the box stops clicks inside from reaching the overlay
// onMouseDown instead of onClick: selecting text inside and releasing the mouse outside won't close it by accident
// children = whatever is written between <Modal>...</Modal>