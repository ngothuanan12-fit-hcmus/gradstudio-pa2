import { useEffect, useRef } from 'react';
import BookingSummary from './BookingSummary.jsx';
import DepositCard from './DepositCard.jsx';
import Icon from './Icon.jsx';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

// Accessible modal sheet on mobile & iPad (<1280px) presenting BookingSummary and DepositCard over a blurred backdrop.
export default function BillSheet({ open, onClose, triggerRef, booking, paymentsQuery }) {
  const backdropRef = useRef(null);
  const pressedOnBackdrop = useRef(false);
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousFocus = triggerRef?.current || document.activeElement;
    document.body.classList.add('modal-open');

    const focusFrame = requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(dialogRef.current.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
          (el) => el.getClientRects().length > 0,
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            event.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('modal-open');
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [open, onClose, triggerRef]);

  if (!open || !booking) return null;

  return (
    <div
      ref={backdropRef}
      className="bill-backdrop"
      onMouseDown={(event) => {
        pressedOnBackdrop.current = event.target === backdropRef.current;
      }}
      onClick={(event) => {
        // Closed on the click, not on the press: the browser moves focus to <body> on the press, after the effect below
        // has put it back on the button that opened the sheet. A drag that starts in the sheet does not close it.
        if (pressedOnBackdrop.current && event.target === backdropRef.current) onClose();
        pressedOnBackdrop.current = false;
      }}
    >
      <div
        ref={dialogRef}
        id="bill-sheet"
        className="bill-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-sheet-title"
      >
        <div className="bill-sheet-header">
          <h2 id="bill-sheet-title" className="bill-sheet-title">
            Hóa đơn
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="bill-sheet-close"
            aria-label="Đóng hóa đơn và thanh toán"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="bill-sheet-content">
          <BookingSummary booking={booking} />
          <DepositCard key={booking.id} booking={booking} paymentsQuery={paymentsQuery} />
        </div>
      </div>
    </div>
  );
}
