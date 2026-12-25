import { useEffect, useState } from 'react';

// A list of messages that scrolls inside its box. Returns whether it is scrolled up from its foot (more than 24 px). If
// it is at the foot when the box changes size (the phone is turned, the keyboard opens, the message box grows), it stays
// there, so the newest message does not slip out of view; scrolled up, the message being read stays where it is. A
// message opened with "Xem thêm" makes the list longer, not the box: then the place is only measured again. `shown`
// changes when the box first appears (its data has loaded).
export default function useAtFoot(ref, shown) {
  const [scrolledUp, setScrolledUp] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let atFoot = true;
    let height = null;
    function measure() {
      atFoot = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
      setScrolledUp(!atFoot);
    }
    // Not while the box has a new size the observer has yet to see: it would read as scrolled up.
    function scrolled() {
      if (height === null || el.clientHeight === height) measure();
    }
    const sizes = new ResizeObserver((changes) => {
      // The first call only tells the sizes the page opened with.
      const first = height === null;
      height = el.clientHeight;
      if (first) return;
      if (atFoot && changes.some((change) => change.target === el)) el.scrollTop = el.scrollHeight;
      measure();
    });
    sizes.observe(el);
    if (el.firstElementChild) sizes.observe(el.firstElementChild);
    el.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      sizes.disconnect();
      el.removeEventListener('scroll', scrolled);
    };
  }, [ref, shown]);

  return scrolledUp;
}
