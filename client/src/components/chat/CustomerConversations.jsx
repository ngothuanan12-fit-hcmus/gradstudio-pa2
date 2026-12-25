import { useRef } from 'react';
import { Link, useOutletContext } from 'react-router';
import useStudioClock from '../../clock/useStudioClock.js';
import Button from '../Button.jsx';
import ErrorState from '../ErrorState.jsx';
import Icon from '../Icon.jsx';
import { bookingOf, matches, nameOf } from './conversationRow.js';
import ConversationRows, {
  ConversationScroll,
  DateTile,
  RowsEmpty,
  RowsLoading,
  RowsNote,
} from './ConversationRows.jsx';
import ConversationSearch from './ConversationSearch.jsx';

// The four statuses of the contract in three groups the customer reads at a glance. "Đang mở" is every conversation
// that is not Hoàn thành, the same "open" as destinationOf (Conversations.jsx).
const FILTERS = [
  { id: 'all', label: 'Tất cả', test: () => true },
  { id: 'open', label: 'Đang mở', test: (c) => c.status !== 'Hoàn thành' },
  { id: 'done', label: 'Hoàn thành', test: (c) => c.status === 'Hoàn thành' },
];

// From this many conversations on, the list has a search box; fewer are read at a glance. The filter is always there (An,
// 2026-12-25), but for a customer with no conversation at all.
const MANY = 8;

// The customer's conversations, newest first, with the page's title: /tu-van, and beside the chat where there is room
// for both (COLUMNS in screens.js). `currentId` is the open one; on /tu-van/moi (`isNew`) the round "new conversation"
// link is the current page.
export default function CustomerConversations({ currentId = null, isNew = false }) {
  const { conversations, bookings, replies, listView, listScroll } = useOutletContext();
  const { today } = useStudioClock();
  const [unsent] = replies;
  const [{ filter, words }, setView] = listView;
  const title = useRef(null);
  const active = FILTERS.find((f) => f.id === filter);

  // The rows wait for the bookings too, which hold their names; if those cannot load, the rows show without them.
  const items = conversations.data;
  const waiting = !items || (!bookings.data && bookings.status !== 'error' && items.some((c) => c.bookingId));
  const many = Boolean(items) && items.length >= MANY;
  const canFilter = items ? items.length > 0 : conversations.status !== 'error';
  const shown = items?.filter(
    (c) =>
      active.test(c) &&
      (!many || matches(words, nameOf(c, bookingOf(c, bookings.data), 'customer'), c.lastMessage.text, c.bookingId)),
  );

  // The button goes away with the empty result, so the focus moves to the title.
  function showAll() {
    setView({ filter: 'all', words: '' });
    title.current?.focus();
  }

  let body;
  if (conversations.status === 'error' && !items) {
    body = <ErrorState error={conversations.error} onRetry={conversations.retry} />;
  } else if (waiting) {
    body = <RowsLoading />;
  } else if (!items.length) {
    body = (
      <RowsEmpty title="Chưa có tin nhắn nào" text="Nhắn studio để hỏi gói chụp hoặc gửi yêu cầu đặt lịch.">
        <Button to="/tu-van/moi">Nhắn studio</Button>
      </RowsEmpty>
    );
  } else if (!shown.length) {
    body = (
      <RowsEmpty title="Không có hội thoại nào khớp">
        <Button variant="secondary" onClick={showAll}>
          Xem tất cả
        </Button>
      </RowsEmpty>
    );
  } else {
    body = (
      <>
        {conversations.status === 'error' ? (
          <RowsNote text="Chưa cập nhật được danh sách hội thoại." onRetry={conversations.retry} />
        ) : null}
        {bookings.status === 'error' && !bookings.data ? (
          <RowsNote text="Chưa tải được ngày chụp và tiền cọc của các hội thoại." onRetry={bookings.retry} />
        ) : null}
        <ConversationRows
          items={shown}
          viewer="customer"
          bookings={bookings.data}
          today={today}
          currentId={currentId}
          to={(c) => `/tu-van/${c.id}`}
          tile={(c, booking) => <DateTile booking={booking} today={today} />}
          unsent={(id) => (unsent[id]?.failed ? unsent[id].text.trim() : '')}
        />
      </>
    );
  }

  return (
    <section className="convo-pane" aria-labelledby="my-conversations">
      <div className="convo-head">
        <h1 className="page-title" id="my-conversations" ref={title} tabIndex={-1}>
          Hội thoại
        </h1>
        <Link
          className="conv-new-btn"
          to="/tu-van/moi"
          aria-label="Bắt đầu hội thoại mới"
          aria-current={isNew ? 'page' : undefined}
        >
          <Icon name="compose" />
          <span className="send-tip" aria-hidden="true">
            Hội thoại mới
          </span>
        </Link>
        {canFilter ? (
          <div className="convo-tools">
            {many ? (
              <ConversationSearch
                id="my-conversations-search"
                value={words}
                placeholder="Tên buổi chụp hoặc nội dung"
                onChange={(next) => setView((v) => ({ ...v, words: next }))}
              />
            ) : null}
            <div className="conv-filter" role="group" aria-label="Lọc hội thoại theo trạng thái">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={f.id === filter}
                  onClick={() => setView((v) => ({ ...v, filter: f.id }))}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <ConversationScroll kept={listScroll}>{body}</ConversationScroll>
    </section>
  );
}
