import { useEffect, useRef } from 'react';

// Room for a phone's on-screen keyboard. The keyboard covers the page without changing its height (`dvh` does not follow
// it), so the message box can end up under the keys. While it is open, the element this ref is on gets `data-keyboard`
// and `--visible-h`, the height still in view; the stylesheets use them for a phone on its side. A zoomed page is left
// alone: there the visible part is smaller without a keyboard.
const KEYBOARD_MIN = 100;

export default function useKeyboardRoom() {
  const ref = useRef(null);

  useEffect(() => {
    const view = window.visualViewport;
    const shell = ref.current;
    if (!view || !shell) return undefined;
    function fit() {
      const covered = document.documentElement.clientHeight - view.height;
      const open = Math.abs(view.scale - 1) < 0.01 && covered > KEYBOARD_MIN;
      shell.toggleAttribute('data-keyboard', open);
      shell.style.setProperty('--visible-h', `${Math.floor(view.height)}px`);
    }
    fit();
    view.addEventListener('resize', fit);
    return () => view.removeEventListener('resize', fit);
  }, []);

  return ref;
}
