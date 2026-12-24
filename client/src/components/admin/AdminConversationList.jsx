import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import DataState from '../DataState.jsx';
import EmptyState from '../EmptyState.jsx';
import Icon from '../Icon.jsx';
import { LANDSCAPE } from '../chat/screens.js';
import useMediaQuery from '../useMediaQuery.js';
import { formatConvListTime } from '../../utils/date.js';
import { formatMoment } from '../../utils/moment.js';
import { CONV_DOT_META } from '../../utils/status.js';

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

// Left column of the Admin workspace: instant search, sliding status filter bar, and router-linked rows.
export default function AdminConversationList({
  conversationsQuery,
  activeId,
  search,
  onSearchChange,
  statusFilter,
  onFilterChange,
  isPrimaryHeading = true,
  headingRef,
}) {
  const HeadingTag = isPrimaryHeading ? 'h1' : 'h2';
  const isNarrow = useMediaQuery('(max-width: 479px)');
  const isWideSingleView = useMediaQuery('(min-width: 640px) and (max-width: 1279px)');
  // On a phone on its side the filter shares one row with the title and the search box, so fewer options show at a time.
  const isLandscape = useMediaQuery(LANDSCAPE);
  const isSmallLandscape = useMediaQuery(`${LANDSCAPE} and (max-width: 767px)`);
  const visibleCount = isNarrow || isSmallLandscape ? 2 : isWideSingleView && !isLandscape ? FILTERS.length : 3;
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

  return (
    <section className="admin-card admin-convs" aria-labelledby="admin-convs-title">
      <div className="convs-head">
        <HeadingTag
          id="admin-convs-title"
          ref={headingRef}
          tabIndex={isPrimaryHeading ? -1 : undefined}
          className="heading"
        >
          Hội thoại
        </HeadingTag>
        <div className="conv-search-group">
          <label className="field-label" htmlFor="conv-search">
            Tìm hội thoại
          </label>
          <div className="conv-search-wrap">
            <span className="conv-search-icon" aria-hidden="true">
              <Icon name="search" />
            </span>
            <input
              id="conv-search"
              className="conv-search-input"
              type="search"
              value={search}
              placeholder="Tên khách hoặc nội dung tin nhắn"
              autoComplete="off"
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </div>
        </div>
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

      <div className="convs-scroll">
        <DataState query={conversationsQuery} emptyText="Chưa có hội thoại nào." loadingLabel="Đang tải hội thoại…">
          {(list) => {
            const latestDate = list[0]?.updatedAt?.slice(0, 10) || null;
            const keyword = search.trim().toLowerCase();
            const visible = list.filter((c) => {
              const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
              const matchesSearch =
                !keyword ||
                c.customer.name.toLowerCase().includes(keyword) ||
                (c.lastMessage?.text || '').toLowerCase().includes(keyword);
              return matchesStatus && matchesSearch;
            });

            if (!visible.length) {
              return <EmptyState>Không có hội thoại khớp. Thử từ khóa khác hoặc bỏ bộ lọc.</EmptyState>;
            }

            return (
              <ul className="conv-list" aria-label="Danh sách hội thoại">
                {visible.map((c) => {
                  const isActive = c.id === activeId;
                  const dot = CONV_DOT_META[c.status] || CONV_DOT_META['Chưa trả lời'];
                  const unread = typeof c.unread === 'number' ? c.unread : c.status === 'Chưa trả lời' ? 1 : 0;
                  return (
                    <li key={c.id}>
                      <Link
                        className={`conv-item${isActive ? ' is-active' : ''}`}
                        to={`/quan-ly/hoi-thoai/${c.id}`}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <span className="conv-avatar">
                          <span aria-hidden="true">{c.customer.name.charAt(0)}</span>
                          <span className={`conv-status-dot ${dot.cls}`} title={c.status}>
                            <Icon name={dot.icon} />
                            <span className="sr-only">{c.status}</span>
                          </span>
                        </span>
                        <span className="conv-body">
                          <span className="conv-line">
                            <span className="conv-name">{c.customer.name}</span>
                            <time className="conv-time" dateTime={c.updatedAt} title={formatMoment(c.updatedAt)}>
                              {formatConvListTime(c.updatedAt, latestDate)}
                            </time>
                          </span>
                          <span className="conv-line">
                            <span className="conv-last">{c.lastMessage?.text || ''}</span>
                            {unread > 0 ? (
                              <span className="conv-unread">
                                {unread}
                                <span className="sr-only"> chưa trả lời</span>
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            );
          }}
        </DataState>
      </div>
    </section>
  );
}
