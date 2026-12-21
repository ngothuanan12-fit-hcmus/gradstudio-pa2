import { createContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';

export const ClockContext = createContext(0);

// The studio's now comes from the server (GET /api/clock, docs/api/02-catalogue.md): APP_NOW where it is set, as on the
// marking day, when the browser's today is past the story's 24/10/2026. It is read once, and kept as an offset from
// the browser's clock, so it moves on as time passes. Until the server answers, or if it cannot, the offset is 0 and
// the browser's clock stands in.
export function ClockProvider({ children }) {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api('/clock', { signal: controller.signal }).then(
      (clock) => {
        const at = Date.parse(clock?.now);
        if (!Number.isNaN(at)) setOffset(at - new Date().getTime());
      },
      () => {},
    );
    return () => controller.abort();
  }, []);

  return <ClockContext.Provider value={offset}>{children}</ClockContext.Provider>;
}
