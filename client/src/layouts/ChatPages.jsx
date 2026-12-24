import { useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { EMPTY_REQUEST } from '../components/chat/bookingRequest.js';

// The customer's three chat pages (/tu-van, /tu-van/moi, /tu-van/:id) as one place: what is typed for a new message and
// its booking request is held here, above them, so closing the form, reading another conversation or sending a message
// does not lose it. In memory only: it goes when the customer leaves the chat, signs out or reloads the page. The pages
// take it with useOutletContext(). A package chosen on the home page arrives in the router's state, never in the URL.
export default function ChatPages() {
  const { state } = useLocation();
  const kept = useState(() => ({
    text: '',
    ...EMPTY_REQUEST,
    'request.serviceId': state?.serviceId || '',
    attached: null,
  }));
  return <Outlet context={kept} />;
}
