import { formatMoment } from '../../utils/moment.js';
import Icon from '../Icon.jsx';
import ProposalCard from './ProposalCard.jsx';
import RequestCard from './RequestCard.jsx';

// The messages of one conversation, oldest first, in the page's own flow (no inner scrolling box, so nothing is cut
// off at any width). `viewer` is 'customer' or 'studio': that side's messages sit on the right. `proposalActions`
// renders the answer buttons under an open proposal (the customer's screen only). Each message is a row: the bubble,
// then under it, outside the bubble and on the same side, its time; the viewer's own messages add one tick, "sent"
// (the API has no read status, so no second tick). `status`, the conversation's, goes to each booking request's card.
export default function MessageList({ messages, viewer, proposalActions, status }) {
  const mine = (m) => (viewer === 'customer' ? m.from === 'customer' : m.from === 'studio');
  return (
    <ol className="msg-list">
      {messages.map((m) => (
        <li key={m.id} className={mine(m) ? 'msg-row msg-row-mine' : 'msg-row'}>
          <div className={mine(m) ? 'msg msg-mine' : 'msg'}>
            <p className="msg-who">{mine(m) ? 'Bạn' : m.authorName}</p>
            <p className="msg-text">{m.text}</p>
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
        </li>
      ))}
    </ol>
  );
}
