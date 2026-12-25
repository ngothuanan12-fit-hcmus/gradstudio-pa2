// The screen sizes the scripts of the chat pages ask about, the customer's and the studio's, in one place. The
// stylesheets write the same conditions in their @media (chat.css, admin.css): change both together.

// A phone on its side. It wins over every width: 844 × 390 px is wider than 768 px, yet has no room for the wide layout.
export const LANDSCAPE = '(orientation: landscape) and (max-height: 500px)';

// Room for two columns, the list and the chat (An's design: above 768 px). Never LANDSCAPE.
export const COLUMNS = '(min-width: 769px) and (min-height: 501px)';

// Room for the studio's third column, the booking. Below it the booking takes the chat's place.
export const PANELS = '(min-width: 1280px) and (min-height: 501px)';

// Where the booking form lies over the page: up to 768 px wide (An's design), and on a screen up to 600 px tall, where a
// tray inside the chat panel has no room for a field. In LANDSCAPE it is a drawer at the right instead of a sheet.
export const SHEET = '(max-width: 768px), (max-height: 600px)';
