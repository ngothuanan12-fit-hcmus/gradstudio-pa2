import Icon from '../Icon.jsx';
import { draftLine } from './bookingRequest.js';

// The unfinished booking request, right above the message box: what it is about and what is still missing, and the
// button that opens the form again (`children`). A dashed edge, unlike the request attached to the message, which has a
// solid accent one: this one does not go with the message.
export default function DraftCard({ request, serviceName, children }) {
  return (
    <div className="book-draft" role="group" aria-label="Đặt lịch đang soạn">
      <span className="book-draft-icon" aria-hidden="true">
        <Icon name="calendar" />
      </span>
      <span className="book-draft-text">
        <strong>Đặt lịch đang soạn</strong>
        <span>{draftLine(request, serviceName)}</span>
      </span>
      {children}
    </div>
  );
}
