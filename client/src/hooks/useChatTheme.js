import { useSyncExternalStore } from 'react';

// Light or dark on the customer's chat pages (/tu-van, /tu-van/moi, /tu-van/:id). Each path mounts a screen of its own,
// so the choice is kept here, outside them, and stays from one to the next. In memory only, as on the sign-in page: a
// reload starts dark again.
let theme = 'cinema';
const listeners = new Set();

function subscribe(notify) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

function toggle() {
  theme = theme === 'cinema' ? 'studio' : 'cinema';
  listeners.forEach((notify) => notify());
}

export default function useChatTheme() {
  return [useSyncExternalStore(subscribe, () => theme), toggle];
}
