import { useLayoutEffect, useRef } from 'react';

const TOUCH_ONLY = '(hover: none) and (pointer: coarse)';

// One line of the message box (composer.css).
const LINE = 24;

// How the customer's message box behaves (ChatComposer.jsx), as a chat app's composer:
// - Enter sends the form and Shift+Enter starts a new line (An, 2026-12-02). Not while an input method is still composing
//   a letter (Vietnamese accents on some keyboards), and not on a touch-only screen, whose keyboard has no Shift+Enter:
//   there Enter is a new line and the send button sends.
// - The stylesheet makes the box as tall as its text. The script only marks the row `data-tall` once the text takes a
//   second line, and until the box is empty again: on a narrow phone the box then has the whole width, with the buttons
//   under it, and going back and forth with every line would make it jump.
// - `data-more` on the frame while some of the text is hidden above, for the shadow at its top edge.
export default function useChatBox(value) {
  const row = useRef(null);
  const text = useRef(null);

  useLayoutEffect(() => {
    function mark() {
      const el = row.current;
      const tall = value !== '' && (el.hasAttribute('data-tall') || text.current.offsetHeight > LINE);
      el.toggleAttribute('data-tall', tall);
    }
    mark();
    // Writing at the end, or a long text pasted there: the browser stops a few pixels short, which shows a sliver of the
    // line above.
    const box = text.current.querySelector('textarea');
    if (document.activeElement === box && box.selectionStart === value.length) box.scrollTop = box.scrollHeight;
    window.addEventListener('resize', mark);
    return () => window.removeEventListener('resize', mark);
  }, [value]);

  function onKeyDown(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (window.matchMedia(TOUCH_ONLY).matches) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  function onScroll(event) {
    const box = event.currentTarget;
    box.closest('.composer-frame').toggleAttribute('data-more', box.scrollTop > 0);
  }

  return { row, text, onKeyDown, onScroll };
}
