// Small icons drawn for this project, used beside a word (never alone), so a status keeps its shape in greyscale.
// They take the text's size and colour, and screen readers skip them because the word is right next to them.
// Drawn as inline SVG instead of symbol characters, which change with the system font and can turn into emoji.
const PATHS = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: (
    <>
      <path d="M12 3.5L2.5 20h19L12 3.5z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.25v.25" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  circle: <circle cx="12" cy="12" r="7.5" />,
  done: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 12.5l2.75 2.75L16 10" />
    </>
  ),
  diamond: <path d="M12 3.5l8.5 8.5-8.5 8.5L3.5 12 12 3.5z" />,
  square: <rect x="5" y="5" width="14" height="14" rx="2" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M14.5 4.5v15" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
    </>
  ),
  'calendar-check': (
    <>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4M8.5 15l2.5 2.5L16 12.5" />
    </>
  ),
  'chat-bubble': (
    <>
      <path d="M4.5 6.5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4.5 3v-3a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z" />
      <path d="M8.5 11.5h5" />
    </>
  ),
  // A new conversation: a square with a pen (the Minimal Soft UI design's "compose").
  compose: (
    <>
      <path d="M11 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V13" />
      <path d="M17.5 3.5l3 3-8 8H9.5v-3l8-8z" />
    </>
  ),
  // The booking request attached to a message: a note with lines (opens the booking form).
  note: (
    <>
      <path d="M6.5 3.5h8l4 4v11a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
      <path d="M14.5 3.5v4h4" />
      <path d="M8.5 12h7M8.5 15.5h5" />
    </>
  ),
  // Edit: a pen.
  edit: <path d="M15.5 4.5l4 4L9 19H5v-4L15.5 4.5z" />,
  'alert-bubble': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v5M12 16v.5" />
    </>
  ),
  'double-check': (
    <>
      <path d="M3.5 12.5l4 4L15 8" />
      <path d="M9.5 14l2.5 2.5L20.5 8" />
    </>
  ),
  'chevron-left': <path d="M15 5.5L8.5 12 15 18.5" />,
  'chevron-right': <path d="M9 5.5L15.5 12 9 18.5" />,
  'chevron-down': <path d="M6.5 9.5L12 15l5.5-5.5" />,
  'chevron-up': <path d="M6.5 14.5L12 9l5.5 5.5" />,
  'arrow-left': <path d="M19 12H5.5M11 6.5L5.5 12 11 17.5" />,
  camera: (
    <>
      <path d="M4 8.5a2 2 0 0 1 2-2h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9z" />
      <circle cx="12" cy="13" r="3.2" />
    </>
  ),
  sparkles: (
    <>
      <path d="M12 3.5l1.7 4.8L18.5 10l-4.8 1.7L12 16.5l-1.7-4.8L5.5 10l4.8-1.7L12 3.5z" />
      <path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" />
    </>
  ),
  bell: (
    <>
      <path d="M6.5 16.5h11l-1.3-2.1a5 5 0 0 1-.7-2.6V10a3.5 3.5 0 0 0-7 0v1.8a5 5 0 0 1-.7 2.6L6.5 16.5z" />
      <path d="M10 17.5a2 2 0 0 0 4 0" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z" />
      <path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  upload: (
    <>
      <path d="M12 15.5V4.5" />
      <path d="M7.5 9L12 4.5 16.5 9" />
      <path d="M4.5 15.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2" />
    </>
  ),
  menu: <path d="M4 6.5h16M4 12h16M4 17.5h16" />,
  send: <path d="M21 3.5L10.5 14M21 3.5l-6.5 17.5-4-7-7-4L21 3.5z" />,
  logout: (
    <>
      <path d="M10 4.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h4" />
      <path d="M15.5 16.5L20 12l-4.5-4.5" />
      <path d="M20 12H9.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M15 5.5V5a1.5 1.5 0 0 0-1.5-1.5h-8A1.5 1.5 0 0 0 4 5v8a1.5 1.5 0 0 0 1.5 1.5H6" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 4l16 16" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  moon: <path d="M20.5 13A8.5 8.5 0 1 1 11 3.5 6.6 6.6 0 0 0 20.5 13z" />,
};

export default function Icon({ name }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {PATHS[name] || PATHS.circle}
    </svg>
  );
}
