import { useEffect, useId, useRef } from 'react';
import { useI18n } from '../i18n/LanguageContext';
import './Modal.css';


// everything inside the dialog that can take keyboard focus
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';


// a dialog drawn as a sticky note taped onto the page (look: Modal.css)
// keyboard rules of a modal dialog:
// - on open, focus goes into the dialog (a field with autoFocus keeps it, otherwise the dialog itself,
//   so a screen reader reads its title first)
// - Tab / Shift+Tab cycle inside the dialog, they never reach the page behind it
// - Esc closes; on close, focus returns to the element that opened the dialog
function Modal({ title, onClose, children }) {
  const { t } = useI18n();
  const boxRef = useRef(null);
  const titleId = useId();   // unique id, links the dialog to its heading (aria-labelledby)

  useEffect(() => {   // Esc closes the modal
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {   // focus in on open, back to the opener on close
    const opener = document.activeElement;
    const box = boxRef.current;
    if (!box.contains(document.activeElement)) box.focus();
    return () => {
      // the opener may be gone (e.g. the calendar re-rendered its events after a change)
      if (opener && opener.isConnected && typeof opener.focus === 'function') opener.focus();
    };
  }, []);

  const trapTab = (e) => {   // keep Tab inside the dialog: from the last control back to the first and vice versa
    if (e.key !== 'Tab') return;
    const items = [...boxRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length);   // only visible ones
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === boxRef.current)) {
      e.preventDefault();
      last.focus();
    }
    else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div
        ref={boxRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}   // can be focused by code (on open), but is not a Tab stop
        onKeyDown={trapTab}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-scroll">
          <div className="modal-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>×</button>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}


export default Modal;

// click on the dark overlay closes the modal; stopPropagation on the box stops clicks inside from reaching the overlay
// onMouseDown instead of onClick: selecting text inside and releasing the mouse outside won't close it by accident
// children = whatever is written between <Modal>...</Modal>
// .modal-scroll scrolls long content; the scroll is not on .modal itself, otherwise the tape over its top edge would be cut off