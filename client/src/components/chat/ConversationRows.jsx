import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router';
import { formatMoment } from '../../utils/moment.js';
import { vnDateLong } from '../../utils/date.js';
import Button from '../Button.jsx';
import Icon from '../Icon.jsx';
import { bookingOf, isOver, nameOf, timeOf, todoOf } from './conversationRow.js';
import '../../styles/conversations.css';

// The rows of the conversation list, the same for the customer and the studio (An's design, 2026-12-24): a 44 px tile,
// the name and the time, the last message, and a third line only when the person reading has something to do. The two
// lists differ in the tile (`tile`) and in where a row leads (`to`).
// `unsent(id)`: a message that could not be sent, still in that conversation's box.
// The contract has no count of unread messages; a row shows one only if the API ever gives it, and never on the open
// conversation.
export default function ConversationRows({ items, viewer, bookings, today, currentId, to, tile, unsent }) {
  return (
    <ul className="convo-list" aria-label="Danh sách hội thoại">
      {items.map((c) => {
        const booking = bookingOf(c, bookings);
        const isOpen = c.id === currentId;
        const unread = isOpen ? 0 : c.unread || 0;
        const failed = unsent(c.id);
        const todo = todoOf(c, booking, viewer);
        return (
          <li key={c.id}>
            <Link
              className={unread ? 'convo-row is-unread' : 'convo-row'}
              to={to(c)}
              aria-current={isOpen ? 'page' : undefined}
            >
              {tile(c, booking)}
              <span className="convo-name">{nameOf(c, booking, viewer)} </span>
              <time className="convo-time" dateTime={c.updatedAt} title={formatMoment(c.updatedAt)}>
                {timeOf(c.updatedAt, today)}{' '}
              </time>
              <span className={failed ? 'convo-last is-failed' : 'convo-last'}>
                {failed ? 'Chưa gửi được: ' : c.lastMessage.from === viewer ? 'Bạn: ' : null}
                {failed || c.lastMessage.text}{' '}
              </span>
              {unread ? (
                <span className="convo-count">
                  <span aria-hidden="true">{unread > 99 ? '99+' : unread}</span>
                  <span className="sr-only">{unread} tin chưa đọc </span>
                </span>
              ) : null}
              {todo ? (
                <span className="convo-todo">
                  <Icon name="alert-bubble" />
                  <span>{todo}</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// The customer's tile: the day of the session, quiet once it is over, or a chat bubble when there is no session yet.
export function DateTile({ booking, today }) {
  if (!booking) {
    return (
      <span className="convo-tile" aria-hidden="true">
        <Icon name="chat-bubble" />
      </span>
    );
  }
  return (
    <span className={isOver(booking, today) ? 'convo-tile convo-date is-over' : 'convo-tile convo-date'}>
      <span className="convo-day" aria-hidden="true">
        {booking.date.slice(8, 10)}
      </span>
      <span className="convo-month" aria-hidden="true">
        Th{Number(booking.date.slice(5, 7))}
      </span>
      <span className="sr-only">Buổi chụp {vnDateLong(booking.date)} </span>
    </span>
  );
}

// The part that scrolls, under the title and the tools. `kept` is a ref of the page above, which outlives the list: the
// place in the list is written there, and taken back when the list shows again.
export function ConversationScroll({ kept, children }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    box.current.scrollTop = kept.current;
  }, [kept]);
  function keep(event) {
    kept.current = event.currentTarget.scrollTop;
  }
  return (
    <div className="convo-scroll" ref={box} onScroll={keep}>
      {children}
    </div>
  );
}

// The first load: grey rows of the real size, so nothing moves when the list arrives.
const GHOSTS = ['one', 'two', 'three', 'four'];
export function RowsLoading() {
  return (
    <div className="convo-list" role="status">
      <span className="sr-only">Đang tải hội thoại…</span>
      {GHOSTS.map((name) => (
        <span className="convo-row convo-ghost" key={name} aria-hidden="true">
          <span className="convo-tile" />
          <span className="convo-name" />
          <span className="convo-last" />
        </span>
      ))}
    </div>
  );
}

// Above the rows already there, when a part of them could not be loaded or read again.
export function RowsNote({ text, onRetry }) {
  return (
    <div className="convo-note" role="alert">
      <p>{text}</p>
      <Button variant="secondary" onClick={onRetry}>
        Thử lại
      </Button>
    </div>
  );
}

// Nothing to list: no conversation yet, or none that matches. `children` is the way on (a button).
export function RowsEmpty({ title, text, children }) {
  return (
    <div className="convo-empty">
      <span className="convo-tile" aria-hidden="true">
        <Icon name="chat-bubble" />
      </span>
      <p className="convo-empty-title">{title}</p>
      {text ? <p className="convo-empty-text">{text}</p> : null}
      {children}
    </div>
  );
}
