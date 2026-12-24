import { useEffect, useState } from 'react';

// A list of messages that scrolls inside its box. Returns whether it is scrolled up from its foot (more than 24 px). If
// it is at the foot when the box changes size (the phone is turned, the keyboard opens), it stays there, so the newest
// message does not slip out of view. `shown` changes when the box first appears (its data has loaded).
export default function useAtFoot(ref, shown) {
  const [scrolledUp, setScrolledUp] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const view = window.visualViewport;
    let atFoot = true;
    let frame = 0;
    function measure() {
      atFoot = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
      setScrolledUp(!atFoot);
    }
    function resized() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (atFoot) el.scrollTop = el.scrollHeight;
        measure();
      });
    }
    el.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', resized);
    view?.addEventListener('resize', resized);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', measure);
      window.removeEventListener('resize', resized);
      view?.removeEventListener('resize', resized);
    };
  }, [ref, shown]);

  return scrolledUp;
}
