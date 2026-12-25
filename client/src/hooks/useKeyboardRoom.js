import { useEffect, useRef } from 'react';

// Room for a phone's on-screen keyboard. The keyboard covers the page without changing its height (`dvh` does not follow
// it), so the message box can end up under the keys. This is the one place that works out the height still in view. While
// the keyboard is open, the element this ref is on (the page's shell) gets:
// - `data-keyboard`: "open", "short" (less than 320 px in view) or "tiny" (less than 140 px), for the stylesheets;
// - `--visible-h`, the height in view, and `--visible-top`, how far the browser has moved that part down the page: an
//   iPhone does it to show the field in use, and would push the header out of view.
// Closed, all three go, and the stylesheets fall back to the whole screen. A zoomed page is left alone: there the visible
// part is smaller without a keyboard.
const KEYBOARD_MIN = 100;
const SHORT = 320;
const TINY = 140;

export default function useKeyboardRoom() {
  const ref = useRef(null);

  useEffect(() => {
    const view = window.visualViewport;
    const shell = ref.current;
    if (!view || !shell) return undefined;
    function fit() {
      const height = Math.floor(view.height);
      const covered = document.documentElement.clientHeight - view.height;
      if (Math.abs(view.scale - 1) >= 0.01 || covered <= KEYBOARD_MIN) {
        shell.removeAttribute('data-keyboard');
        shell.style.removeProperty('--visible-h');
        shell.style.removeProperty('--visible-top');
        return;
      }
      let size = 'open';
      if (height < TINY) size = 'tiny';
      else if (height < SHORT) size = 'short';
      shell.setAttribute('data-keyboard', size);
      shell.style.setProperty('--visible-h', `${height}px`);
      shell.style.setProperty('--visible-top', `${Math.max(0, Math.round(view.offsetTop))}px`);
    }
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, []);

  return ref;
}
