import { formatMoment } from '../../utils/moment.js';
import Icon from '../Icon.jsx';
import MessageText from './MessageText.jsx';
import ProposalCard from './ProposalCard.jsx';
import RequestCard from './RequestCard.jsx';

// The messages of one conversation, oldest first, in the page's own flow (no inner scrolling box, so nothing is cut
// off at any width). `viewer` is 'customer' or 'studio': that side's messages sit on the right. `proposalActions`
// renders the answer buttons under an open proposal (the customer's screen only). Each message is a row: the bubble,
// then under it, outside the bubble and on the same side, its time; the viewer's own messages add one tick, "sent"
// (the API has no read status, so no second tick). `status`, the conversation's, goes to each booking request's card.
// Before the first message of each day, a day line ("Thứ Ba, 20/10/2026"), as the design's LongChat: worked out here from
// each message's `at` (the studio's day, the date part of its ISO time), so the API needs nothing more.
const WEEKDAY = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
function dayLine(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${WEEKDAY[new Date(y, m - 1, d).getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export default function MessageList({ messages, viewer, proposalActions, status }) {
  const mine = (m) => (viewer === 'customer' ? m.from === 'customer' : m.from === 'studio');
  return (
    <ol className="msg-list">
      {messages.flatMap((m, i) => [
        i === 0 || messages[i - 1].at.slice(0, 10) !== m.at.slice(0, 10) ? (
          <li key={`day-${m.at.slice(0, 10)}`} className="msg-day">
            <time dateTime={m.at.slice(0, 10)}>{dayLine(m.at)}</time>
          </li>
        ) : null,
        <li key={m.id} className={mine(m) ? 'msg-row msg-row-mine' : 'msg-row'}>
          <div className={mine(m) ? 'msg msg-mine' : 'msg'}>
            <p className="msg-who">{mine(m) ? 'Bạn' : m.authorName}</p>
            <MessageText id={`text-${m.id}`} text={m.text} />
            {m.request ? <RequestCard request={m.request} status={status} /> : null}
            {m.proposal && m.kind === 'proposal' ? (
              <ProposalCard
                proposal={m.proposal}
                viewer={viewer}
                actions={proposalActions ? proposalActions(m.proposal) : null}
              />
            ) : null}
          </div>
          <p className="msg-time">
            <time dateTime={m.at}>{formatMoment(m.at)}</time>
            {mine(m) ? <Icon name="check" /> : null}
          </p>
        </li>,
      ])}
    </ol>
  );
}
