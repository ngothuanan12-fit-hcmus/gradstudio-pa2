import { useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { EMPTY_REQUEST } from '../components/chat/bookingRequest.js';
import useApi from '../hooks/useApi.js';

// The customer's three chat pages (/tu-van, /tu-van/moi, /tu-van/:id) as one place. What must not be lost going from one
// to the next is held here, above them, and the pages take it with useOutletContext():
// - `draft`: what is typed for a new message and its booking request, so closing the form, reading another conversation
//   or sending a message does not lose it. A package chosen on the home page arrives in the router's state, never in the
//   URL;
// - `replies`: per conversation, the reply typed and not sent, and whether sending it failed;
// - `conversations` and `bookings` from the API (a row's name, date and deposit are the booking's), and `listView`, the
//   list's filter and search words, and `listScroll`, the place in it: going back to the list finds it as it was.
// In memory only: it goes when the customer leaves the chat, signs out or reloads the page.
export default function ChatPages() {
  const { state, pathname } = useLocation();
  const draft = useState(() => ({
    text: '',
    ...EMPTY_REQUEST,
    'request.serviceId': state?.serviceId || '',
    attached: null,
  }));
  const replies = useState({});
  const listView = useState({ filter: 'all', words: '' });
  const listScroll = useRef(0);

  // Read again at every step from page to page, behind the list already shown, as when each page loaded its own.
  const conversations = useApi('/conversations');
  const bookings = useApi('/bookings');
  const [readAt, setReadAt] = useState(pathname);
  if (readAt !== pathname) {
    setReadAt(pathname);
    conversations.retry();
    bookings.retry();
  }

  return <Outlet context={{ draft, replies, conversations, bookings, listView, listScroll }} />;
}
