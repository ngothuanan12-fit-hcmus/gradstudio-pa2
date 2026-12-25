import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

// The words of one message on the customer's screen, with the lines its writer made. Up to 12 lines show (An, 2026-12-25:
// 8 to 12; the stylesheet cuts there); a longer one has "Xem thêm", which opens it in its place, and then "Thu gọn".
// Whether it is longer depends on the width, so it is measured on the page: when it appears, when the site's font has
// come, and when the window changes size.
export default function MessageText({ id, text }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useLayoutEffect(() => {
    if (open) return undefined;
    let left = false;
    function measure() {
      const el = ref.current;
      if (!left && el) setLong(el.scrollHeight > el.clientHeight + 1);
    }
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => {
      left = true;
      window.removeEventListener('resize', measure);
    };
  }, [open, text]);

  // Opened, the text goes on below the line it was cut at. Closed from its end, the message would be left above the part
  // in view, so it is brought back.
  function toggle() {
    flushSync(() => setOpen(!open));
    if (open) ref.current.scrollIntoView({ block: 'nearest' });
  }

  return (
    <>
      <p className={open ? 'msg-text' : 'msg-text is-cut'} id={id} ref={ref}>
        {text}
      </p>
      {long ? (
        <button type="button" className="msg-more" aria-expanded={open} aria-controls={id} onClick={toggle}>
          {open ? 'Thu gọn' : 'Xem thêm'}
        </button>
      ) : null}
    </>
  );
}
