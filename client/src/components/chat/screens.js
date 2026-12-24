// The screen sizes the scripts of the chat pages ask about, the customer's and the studio's, in one place. The
// stylesheets write the same conditions in their @media (chat.css, admin.css): change both together.

// A phone on its side. It wins over every width: 844 × 390 px is wider than 768 px, yet has no room for the wide layout.
export const LANDSCAPE = '(orientation: landscape) and (max-height: 500px)';

// Room for the columns side by side (the list and the chat; for the studio, the booking too). Never LANDSCAPE.
export const COLUMNS = '(min-width: 1280px) and (min-height: 501px)';

// Where the booking form lies over the page: up to 768 px wide (An's design), and on a screen up to 600 px tall, where a
// tray inside the chat panel has no room for a field. In LANDSCAPE it is a drawer at the right instead of a sheet.
export const SHEET = '(max-width: 768px), (max-height: 600px)';
