import { useLayoutEffect, useRef } from 'react';
import { COLUMNS } from './screens.js';

const TOUCH_ONLY = '(hover: none) and (pointer: coarse)';

// The customer's message box (G3, G6), as a chat app's composer (An, 2026-12-02):
// - Enter sends the form and Shift+Enter starts a new line. Not while an input method is still composing a letter
//   (Vietnamese accents on some keyboards), and not on a touch-only screen, whose keyboard has no Shift+Enter: there
//   Enter is a new line and the send button sends.
// - The box grows with its text, one line at first, up to a third of the chat panel (from 1280 px the panel has a fixed
//   height) or of the window below 1280 px, where the panel flows in the page; past that it scrolls inside, with the
//   chat's own scrollbar (chat.css). The height is a CSS variable, as ReviewSlider sets its own.
// `shown` changes when the box first appears (a page that renders it once its data has loaded).
export default function useChatBox(value, shown = true) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    function fit() {
      const panel = box.closest('.conv-thread');
      const room = window.matchMedia(COLUMNS).matches && panel ? panel.clientHeight : window.innerHeight;
      box.style.setProperty('--box-h', 'auto');
      const max = Math.max(48, Math.floor(room / 3));
      const edge = box.offsetHeight - box.clientHeight;
      box.style.setProperty('--box-h', `${Math.min(box.scrollHeight + edge, max)}px`);
    }
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value, shown]);

  function onKeyDown(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (window.matchMedia(TOUCH_ONLY).matches) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return { ref, onKeyDown };
}
