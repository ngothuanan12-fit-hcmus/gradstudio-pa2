import { useLayoutEffect } from 'react';

// The browser tab's title and the page's colour theme follow the screen (one HTML file serves every route).
// The cleanup puts back what was there, so the next screen starts from a known state. Before the paint, so no frame shows
// the page in the other theme.
export default function usePageMeta(title, theme) {
  useLayoutEffect(() => {
    const before = { title: document.title, theme: document.documentElement.dataset.theme };
    document.title = title;
    document.documentElement.dataset.theme = theme;
    return () => {
      document.title = before.title;
      document.documentElement.dataset.theme = before.theme;
    };
  }, [title, theme]);
}
