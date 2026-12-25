import { Link } from 'react-router';
import useStudioClock from '../../clock/useStudioClock.js';
import { vnShortDate } from '../../utils/date.js';
import Icon from '../Icon.jsx';
import { DateTile } from './ConversationRows.jsx';

// The head of the customer's chat panel. Beside the list (COLUMNS in screens.js): its title, then `children` (the status,
// or where a new message will go).
export default function ThreadHead({ titleId, children }) {
  return (
    <div className="conv-thread-head">
      <h2 className="conv-thread-title" id={titleId}>
        Hội thoại với GradStudio
      </h2>
      {children}
    </div>
  );
}

// The same head when the chat has the screen to itself, one row: the way back to the list, the conversation's tile and
// name as in the list, and `children` (the status) at the end. The name is the page's title there, so it is its h1. Below
// 360 px the day stands under the status, "18/10", in the tile's place (chat.css).
export function ThreadBar({ titleId, name, booking = null, children }) {
  const { today } = useStudioClock();
  return (
    <div className="conv-thread-head conv-thread-bar">
      <Link className="conv-head-back" to="/tu-van" aria-label="Tất cả hội thoại">
        <Icon name="chevron-left" />
      </Link>
      <DateTile booking={booking} today={today} />
      <h1 className="conv-thread-title" id={titleId}>
        {name}
      </h1>
      {children}
      {booking ? (
        <span className="conv-thread-day">
          <span className="sr-only">Buổi chụp </span>
          {vnShortDate(booking.date)}
        </span>
      ) : null}
    </div>
  );
}
