import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

// The header's menu below 1280 px, folded under a Menu button (CustomerLayout, AdminLayout). It is open only for the
// page it was opened on, so moving to another page closes it without an effect; a link click and Escape close it too,
// and Escape puts the focus back on the Menu button. `givenRef`: a page's own ref to that button, for a dialog opened from
// the menu, which gives the focus back to it (ScheduleSheet).
export default function useFoldMenu(givenRef) {
  const { pathname } = useLocation();
  const [openOn, setOpenOn] = useState(null);
  const open = openOn === pathname;
  const ownRef = useRef(null);
  const toggleRef = givenRef ?? ownRef;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpenOn(null);
      toggleRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, toggleRef]);

  return {
    open,
    close: () => setOpenOn(null),
    toggleProps: {
      ref: toggleRef,
      'aria-expanded': open,
      'aria-label': open ? 'Đóng menu' : 'Mở menu',
      onClick: () => setOpenOn(open ? null : pathname),
    },
  };
}
