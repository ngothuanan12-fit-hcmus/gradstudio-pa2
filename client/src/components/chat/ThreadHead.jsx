import { Link } from 'react-router';
import Icon from '../Icon.jsx';

// The head of the customer's chat panel: its title, then `children` (the status, or where a new message will go). On a
// phone on its side (chat.css) it is one row that also holds the way back to the list and the studio's initials, since
// the link above the panel and the page's title are out of view there.
export default function ThreadHead({ titleId, children }) {
  return (
    <div className="conv-thread-head">
      <Link className="conv-head-back" to="/tu-van" aria-label="Tất cả hội thoại">
        <Icon name="chevron-left" />
      </Link>
      <span className="conv-head-avatar" aria-hidden="true">
        GS
      </span>
      <h2 className="conv-thread-title" id={titleId}>
        Hội thoại với GradStudio
      </h2>
      {children}
    </div>
  );
}
