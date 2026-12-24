import { useEffect, useRef, useState } from 'react';
import useStudioClock from '../../clock/useStudioClock.js';
import { CONV_DOT_META } from '../../utils/status.js';
import Button from '../Button.jsx';
import ErrorState from '../ErrorState.jsx';
import Icon from '../Icon.jsx';
import { bookingOf, initialsOf, matches, nameOf } from '../chat/conversationRow.js';
import ConversationRows, { ConversationScroll, RowsEmpty, RowsLoading, RowsNote } from '../chat/ConversationRows.jsx';
import ConversationSearch from '../chat/ConversationSearch.jsx';
import { COLUMNS, LANDSCAPE } from '../chat/screens.js';
import useMediaQuery from '../useMediaQuery.js';

const FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'Chưa trả lời', label: 'Chưa trả lời' },
  { id: 'Đang tư vấn', label: 'Đang tư vấn' },
  { id: 'Đã chốt lịch', label: 'Đã chốt lịch' },
  { id: 'Hoàn thành', label: 'Hoàn thành' },
];

function startHoldingIndex(index, visibleCount, total, preferredStart = 0) {
  const maxStart = Math.max(0, total - visibleCount);
  let next = Math.max(0, Math.min(preferredStart, maxStart));
  if (index < next) next = index;
  else if (index >= next + visibleCount) next = index - visibleCount + 1;
  return Math.max(0, Math.min(next, maxStart));
}

// The studio's round tile: the customer's initials, with the conversation's status as a dot (the brief: the Admin sees
// every conversation with its status).
function CustomerTile({ conversation }) {
  const dot = CONV_DOT_META[conversation.status] || CONV_DOT_META['Chưa trả lời'];
  return (
    <span className="convo-tile is-round">
      <span aria-hidden="true">{initialsOf(conversation.customer.name)}</span>
      <span className={`conv-status-dot ${dot.cls}`} title={conversation.status}>
        <Icon name={dot.icon} />
        <span className="sr-only">{conversation.status} </span>
      </span>
    </span>
  );
}

// Left column of the Admin workspace: instant search, sliding status filter bar, and router-linked rows.
export default function AdminConversationList({
  conversationsQuery,
  bookingsQuery,
  activeId,
  drafts,
  keptScroll,
  search,
  onSearchChange,
  statusFilter,
  onFilterChange,
  isPrimaryHeading = true,
  headingRef,
}) {
  const HeadingTag = isPrimaryHeading ? 'h1' : 'h2';
  const isNarrow = useMediaQuery('(max-width: 479px)');
  // Between a phone and the two columns the list has the screen's width.
  const isWideSingleView = useMediaQuery('(min-width: 640px) and (max-width: 768px)');
  const isColumn = useMediaQuery(COLUMNS);
  // On a phone on its side the filter shares one row with the title and the search box, so fewer options show at a time.
  const isLandscape = useMediaQuery(LANDSCAPE);
  const isSmallLandscape = useMediaQuery(`${LANDSCAPE} and (max-width: 767px)`);
  let visibleCount = 3;
  if (isNarrow || isSmallLandscape || isColumn) visibleCount = 2;
  else if (isWideSingleView && !isLandscape) visibleCount = FILTERS.length;
  const maxStart = FILTERS.length - visibleCount;
  const activeIndex = Math.max(
    0,
    FILTERS.findIndex((item) => item.id === statusFilter),
  );

  const [windowStart, setWindowStart] = useState(() => startHoldingIndex(activeIndex, visibleCount, FILTERS.length, 0));
  const [prevSync, setPrevSync] = useState({ activeIndex, visibleCount });
  if (prevSync.activeIndex !== activeIndex || prevSync.visibleCount !== visibleCount) {
    setPrevSync({ activeIndex, visibleCount });
    const adjusted = startHoldingIndex(activeIndex, visibleCount, FILTERS.length, windowStart);
    if (adjusted !== windowStart) {
      setWindowStart(adjusted);
    }
  }

  const [motionReady, setMotionReady] = useState(false);
  const prevBtnRef = useRef(null);
  const nextBtnRef = useRef(null);
  const tabRefs = useRef([]);

  useEffect(() => {
    const frameId = requestAnimationFrame(() => setMotionReady(true));
    return () => cancelAnimationFrame(frameId);
  }, []);

  const safeStart = Math.max(0, Math.min(windowStart, maxStart));
  const canPrev = safeStart > 0;
  const canNext = safeStart + visibleCount < FILTERS.length;

  function stepWindow(delta) {
    const nextStart = Math.max(0, Math.min(maxStart, safeStart + delta));
    if (nextStart === safeStart) return;
    const fromPrev = document.activeElement === prevBtnRef.current;
    const fromNext = document.activeElement === nextBtnRef.current;
    setWindowStart(nextStart);
    if (fromNext && nextStart >= maxStart) {
      requestAnimationFrame(() => {
        tabRefs.current[nextStart + visibleCount - 1]?.focus();
      });
    } else if (fromPrev && nextStart <= 0) {
      requestAnimationFrame(() => {
        tabRefs.current[0]?.focus();
      });
    }
  }

  const { today } = useStudioClock();
  const items = conversationsQuery.data;
  const waiting = !items || (!bookingsQuery.data && bookingsQuery.status !== 'error');
  const shown = items?.filter(
    (c) =>
      (statusFilter === 'all' || c.status === statusFilter) &&
      matches(search, nameOf(c, bookingOf(c, bookingsQuery.data), 'studio'), c.lastMessage.text, c.bookingId),
  );

  // The button goes away with the empty result, so the focus moves to the search box, just emptied.
  function showAll() {
    onSearchChange('');
    onFilterChange('all');
    document.getElementById('conv-search')?.focus();
  }

  let body;
  if (conversationsQuery.status === 'error' && !items) {
    body = <ErrorState error={conversationsQuery.error} onRetry={conversationsQuery.retry} />;
  } else if (waiting) {
    body = <RowsLoading />;
  } else if (!items.length) {
    body = (
      <RowsEmpty
        title="Chưa có hội thoại nào"
        text="Khi khách nhắn tin hoặc gửi yêu cầu đặt lịch, hội thoại sẽ hiện ở đây."
      />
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
        {conversationsQuery.status === 'error' ? (
          <RowsNote text="Chưa cập nhật được danh sách hội thoại." onRetry={conversationsQuery.retry} />
        ) : null}
        {bookingsQuery.status === 'error' && !bookingsQuery.data ? (
          <RowsNote text="Chưa tải được buổi chụp của các hội thoại." onRetry={bookingsQuery.retry} />
        ) : null}
        <ConversationRows
          items={shown}
          viewer="studio"
          bookings={bookingsQuery.data}
          today={today}
          currentId={activeId}
          to={(c) => `/quan-ly/hoi-thoai/${c.id}`}
          tile={(c) => <CustomerTile conversation={c} />}
          unsent={(id) => (drafts[id]?.chatFailed ? (drafts[id].chatText || '').trim() : '')}
        />
      </>
    );
  }

  return (
    <section className="convo-pane admin-convs" aria-labelledby="admin-convs-title">
      <div className="convs-head">
        <HeadingTag
          id="admin-convs-title"
          ref={headingRef}
          tabIndex={isPrimaryHeading ? -1 : undefined}
          className="heading"
        >
          Hội thoại
        </HeadingTag>
        <ConversationSearch
          id="conv-search"
          value={search}
          placeholder="Tên khách hoặc nội dung tin nhắn"
          onChange={onSearchChange}
        />
        <div className="conv-filters" role="group" aria-label="Lọc theo trạng thái">
          {canPrev ? (
            <button
              ref={prevBtnRef}
              type="button"
              className="conv-filters-arrow"
              aria-label="Xem trạng thái trước"
              onClick={() => stepWindow(-1)}
            >
              <Icon name="chevron-left" />
            </button>
          ) : null}

          <div className="conv-filters-viewport">
            <div
              className="conv-filters-track"
              data-vis={visibleCount}
              data-start={safeStart}
              data-active={activeIndex}
              data-ready={motionReady ? 'true' : 'false'}
            >
              <span className="conv-filters-indicator" aria-hidden="true" />
              {FILTERS.map((item, idx) => {
                const isSelected = statusFilter === item.id;
                const isVisible = idx >= safeStart && idx < safeStart + visibleCount;
                return (
                  <button
                    key={item.id}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    className="conv-filters-tab"
                    aria-pressed={isSelected}
                    inert={isVisible ? undefined : true}
                    onClick={() => onFilterChange(item.id)}
                  >
                    <span className="conv-filters-tab-label" data-label={item.label}>
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {canNext ? (
            <button
              ref={nextBtnRef}
              type="button"
              className="conv-filters-arrow is-next"
              aria-label="Xem trạng thái tiếp theo"
              onClick={() => stepWindow(1)}
            >
              <Icon name="chevron-right" />
            </button>
          ) : null}
        </div>
      </div>

      <ConversationScroll kept={keptScroll}>{body}</ConversationScroll>
    </section>
  );
}
