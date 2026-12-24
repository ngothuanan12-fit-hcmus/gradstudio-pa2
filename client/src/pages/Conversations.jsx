import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import CheckField from '../components/CheckField.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';
import Icon from '../components/Icon.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TextField from '../components/TextField.jsx';
import useChatBox from '../components/chat/useChatBox.js';
import useStudioClock from '../clock/useStudioClock.js';
import useMediaQuery from '../components/useMediaQuery.js';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { formatVND } from '../utils/money.js';
import { formatMoment } from '../utils/moment.js';
import { computeDraftPricing } from '../utils/pricing.js';
import { buildStartTimeOptions } from '../utils/schedule.js';
import { CONVERSATION_TONE } from '../utils/status.js';
import '../styles/chat.css';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// The checks of POST /api/conversations (docs/api/03-conversations.md), made before sending. Field names are the
// API's, so a 400 from the API lands on the same fields. The booking request's own checks run on "Xong" too.
function validateRequest(v) {
  const errors = {};
  if (!v['request.serviceId']) errors['request.serviceId'] = 'Chọn dịch vụ.';
  if (!DATE.test(v['request.date'])) errors['request.date'] = 'Chọn ngày muốn chụp.';
  if (!TIME.test(v['request.time'])) errors['request.time'] = 'Chọn giờ muốn chụp.';
  const people = Number(v['request.people']);
  if (!Number.isInteger(people) || people < 1 || people > 200) errors['request.people'] = 'Số người từ 1 đến 200.';
  if (v.costumeId && v.picked[v.costumeId]) {
    // The costume (docs/api/03-conversations.md): one model; how many of each size, 0 to 200 here (0 = none), at
    // least one costume, and no more costumes than people (the team's rule; fewer is fine).
    const counts = Object.values(v.costumeSizes).map((n) => (n === '' ? 0 : Number(n)));
    const total = counts.reduce((a, b) => a + b, 0);
    if (!v['request.extras']) errors['request.extras'] = 'Chọn mẫu trang phục.';
    else if (counts.some((n) => !Number.isInteger(n) || n < 0 || n > 200))
      errors.costumeSizes = 'Số áo mỗi size từ 0 đến 200.';
    else if (total < 1) errors.costumeSizes = 'Chọn số áo cho ít nhất một size.';
    else if (Number.isInteger(people) && total > people) errors.costumeSizes = 'Tổng số áo không quá số người.';
  }
  return errors;
}

// The costume's sizes with a count above 0, in the model's size order, as the API takes them.
function costumeLines(v, extra) {
  const model = extra?.models.find((m) => m.id === v['request.extras']);
  return (model?.sizes || [])
    .map((size) => ({ size, quantity: Number(v.costumeSizes[size] || 0) }))
    .filter((x) => Number.isInteger(x.quantity) && x.quantity > 0);
}

function validate(v) {
  const errors = {};
  if (!v.text.trim() && !v.withRequest) errors.text = 'Nhập tin nhắn hoặc gửi yêu cầu đặt lịch.';
  else if (v.text.length > 1000) errors.text = 'Tin nhắn tối đa 1000 ký tự.';
  return v.withRequest ? { ...errors, ...validateRequest(v) } : errors;
}

// The extras picked, from the list the API gave: a costume sends one entry per size, with its model and count.
function bodyOf(v, extrasList) {
  const body = {};
  if (v.text.trim()) body.text = v.text.trim();
  if (v.withRequest) {
    const extras = Object.keys(v.picked)
      .filter((id) => v.picked[id])
      .flatMap((id) =>
        id === v.costumeId
          ? costumeLines(
              v,
              extrasList?.find((e) => e.id === id),
            ).map(({ size, quantity }) => ({ extraId: id, modelId: v['request.extras'], size, quantity }))
          : [{ extraId: id }],
      );
    body.request = {
      serviceId: v['request.serviceId'],
      ...(v['request.packageId'] ? { packageId: v['request.packageId'] } : {}),
      date: v['request.date'],
      time: v['request.time'],
      people: Number(v['request.people']),
      extras,
    };
  }
  return body;
}

// Where POST /api/conversations puts a message sent from here (03-conversations.md, product owners part II answer 6):
// the conversation without a booking that is not Hoàn thành; if none, a request opens a new one and plain text joins
// the newest conversation that is not Hoàn thành. Newest by `updatedAt`; a tie keeps the one listed first.
function newestConversation(items) {
  if (!items.length) return null;
  return items.reduce((best, cur) => (Date.parse(cur.updatedAt) > Date.parse(best.updatedAt) ? cur : best));
}

export function destinationOf(items, withRequest) {
  const open = (items || []).filter((c) => c.status !== 'Hoàn thành');
  const unbooked = newestConversation(open.filter((c) => c.bookingId === null));
  if (unbooked) return unbooked;
  return withRequest ? null : newestConversation(open);
}

export function destinationNote(target, withRequest) {
  if (!target) {
    return withRequest
      ? 'Yêu cầu đặt lịch sẽ mở một hội thoại mới với studio.'
      : 'Tin gửi đi sẽ mở một hội thoại mới với studio.';
  }
  if (target.bookingId === null) {
    return `Tin nhắn và yêu cầu đặt lịch sẽ được thêm vào hội thoại chưa có booking của bạn (${target.status}, cập nhật ${formatMoment(target.updatedAt)}).`;
  }
  return `Tin nhắn sẽ được thêm vào hội thoại về booking ${target.bookingId}. Muốn đặt lịch mới, thêm yêu cầu đặt lịch bằng nút ghi chú cạnh ô nhập: yêu cầu sẽ mở hội thoại mới.`;
}

// The list's filter, as the design's segmented control: the four statuses of the contract in three groups the
// customer reads at a glance. "Đang mở" is every conversation that is not Hoàn thành, the same "open" as
// destinationOf above. Filtered on screen from GET /api/conversations, with no request of its own.
const FILTERS = [
  { id: 'all', label: 'Tất cả', test: () => true },
  { id: 'open', label: 'Đang mở', test: (c) => c.status !== 'Hoàn thành' },
  { id: 'done', label: 'Hoàn thành', test: (c) => c.status === 'Hoàn thành' },
];

// The customer's conversations, newest first, as cards that open each one; shared by /tu-van, /tu-van/moi and
// /tu-van/:id. On /tu-van/:id `currentId` marks the open card (aria-current). Its head, as the design's list header:
// the segmented filter, and beside it the round "new conversation" link (compose icon, neutral), named for screen
// readers and, from 1280 px, by a tooltip; on /tu-van/moi (`isNew`) it is the current page.
export function ConversationList({ query, currentId = null, isNew = false }) {
  const [filter, setFilter] = useState('all');
  const active = FILTERS.find((f) => f.id === filter);
  return (
    <section className="chat-block conv-master" aria-labelledby="my-conversations">
      {/* Read by screen readers only: the page's h1 already says what the list is. */}
      <h2 className="sr-only" id="my-conversations">
        Danh sách hội thoại
      </h2>
      <div className="conv-list-head">
        <div className="conv-filter" role="group" aria-label="Lọc hội thoại theo trạng thái">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={f.id === filter} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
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
      </div>
      <DataState
        query={query}
        emptyText={
          <>
            Bạn chưa có hội thoại nào.{' '}
            <Link className="conv-empty-link" to="/tu-van/moi">
              Bắt đầu hội thoại mới
            </Link>
          </>
        }
        loadingLabel="Đang tải hội thoại…"
      >
        {(items) => {
          const shown = items.filter(active.test);
          if (!shown.length) return <EmptyState>Không có hội thoại nào ở mục “{active.label}”.</EmptyState>;
          return (
            <ul className="conv-links">
              {shown.map((c) => (
                <li key={c.id}>
                  <Link to={`/tu-van/${c.id}`} aria-current={c.id === currentId ? 'page' : undefined}>
                    {/* Who wrote the last message (lastMessage.from), then its text, cut at two lines. */}
                    <span className="conv-link-text">
                      <span className="conv-link-from">{c.lastMessage.from === 'customer' ? 'Bạn: ' : 'Studio: '}</span>
                      {c.lastMessage.text}
                    </span>
                    <span className="conv-link-meta">
                      <StatusBadge tone={CONVERSATION_TONE[c.status]}>{c.status}</StatusBadge>
                      <time dateTime={c.updatedAt}>{formatMoment(c.updatedAt)}</time>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          );
        }}
      </DataState>
    </section>
  );
}

// The mark of a field that must be filled in: a star to the eye, a word to a screen reader.
function Required() {
  return (
    <>
      <span className="book-required" aria-hidden="true">
        {' *'}
      </span>
      <span className="sr-only"> (bắt buộc)</span>
    </>
  );
}

// A select of the booking form, as the design's Select: the TextField markup (visible label, message tied by
// aria-describedby) with the select in a box that adds the design's chevron. The open list is styled in chat.css where
// the browser allows it (appearance: base-select); elsewhere it is the system's list. Still a native <select>.
function SelectField({ id, label, error, hint, children, ...select }) {
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined;
  return (
    <p className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <span className="book-select">
        <select
          className="input"
          id={id}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...select}
        >
          {children}
        </select>
        <Icon name="chevron-down" />
      </span>
      {hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </p>
  );
}

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKDAY_NAME = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const pad2 = (n) => String(n).padStart(2, '0');
const isoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dayAfter = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const firstOfMonth = (d, delta) => new Date(d.getFullYear(), d.getMonth() + delta, 1);

// The first day the strip shows for a saved YYYY-MM-DD value: today, or the start of the seven days from today that
// hold it.
function startHolding(value, today) {
  if (!DATE.test(value)) return today;
  const [y, m, d] = value.split('-').map(Number);
  const days = Math.round((new Date(y, m - 1, d) - today) / 86400000);
  return days < 0 ? today : dayAfter(today, Math.floor(days / 7) * 7);
}

// "Tháng 12, 2026", or "Tháng 12, 2026 – Tháng 1, 2027" when the seven days run into the next month.
function monthLabel(first, last) {
  const one = (d) => `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
  return first.getMonth() === last.getMonth() ? one(first) : `${one(first)} – ${one(last)}`;
}

// The preferred day, as the plain date strip of An's design (SlotPicker without availability, used with TimePicker):
// the month's name, and at its end "Tháng trước", "Tuần trước", "Tuần sau" and "Tháng sau" (a month goes to its 1st;
// two chevrons for a month, one for a week), then seven days under them, never before the studio's today (useStudioClock: the server's, so the story's 24/10/2026 can be
// picked on the marking day); today underlined, the chosen day filled. No day is marked or blocked: free times
// need the studio's calendar, which a customer cannot read (docs/api/04-schedule.md and 10-admin.md are for the Admin
// and the Superadmin). Written for this project, not copied from the design's source. The days are one tab stop: the
// arrow keys, Home and End move between them, Enter or Space picks one. The tab stop carries the field's name, so a
// check that fails puts the focus on it.
function DateStrip({ id, label, name, value, error, onPick, closedOn = () => false }) {
  const today = dayOf(useStudioClock().today);
  // null: the seven days from today, which follow the studio's today when the server's clock arrives.
  const [shown, setShown] = useState(() => (DATE.test(value) ? startHolding(value, today) : null));
  const start = shown ?? today;
  const [active, setActive] = useState(null);
  const strip = useRef(null);
  const atToday = start <= today;
  const days = Array.from({ length: 7 }, (_, i) => dayAfter(start, i));
  const todayIso = isoDate(today);
  const picked = days.findIndex((d) => isoDate(d) === value);
  const stop = active ?? (picked >= 0 ? picked : 0);
  const errorId = error ? `${id}-error` : undefined;

  function show(next) {
    setShown(next < today ? today : next);
    setActive(null);
    if (strip.current) strip.current.scrollLeft = 0;
  }

  function moveFocus(event) {
    const keys = { ArrowLeft: stop - 1, ArrowRight: stop + 1, Home: 0, End: 6 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = Math.min(6, Math.max(0, keys[event.key]));
    setActive(next);
    strip.current?.querySelectorAll('.book-day')[next]?.focus();
  }

  // A button that cannot go further back stays focusable (aria-disabled), so the focus is not lost when it turns off.
  const nav = (labelText, icon, disabled, onPress, month = false) => (
    <button
      type="button"
      className={month ? 'book-date-nav is-month' : 'book-date-nav'}
      aria-label={labelText}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={() => !disabled && onPress()}
    >
      <Icon name={icon} />
      {month ? <Icon name={icon} /> : null}
    </button>
  );

  return (
    <fieldset className="field book-date">
      <legend className="field-label">{label}</legend>
      <div className="book-date-head">
        <p className="book-date-month" aria-live="polite">
          {monthLabel(days[0], days[6])}
        </p>
        {nav('Tháng trước', 'chevron-left', atToday, () => show(firstOfMonth(start, -1)), true)}
        {nav('Tuần trước', 'chevron-left', atToday, () => show(dayAfter(start, -7)))}
        {nav('Tuần sau', 'chevron-right', false, () => show(dayAfter(start, 7)))}
        {nav('Tháng sau', 'chevron-right', false, () => show(firstOfMonth(start, 1)), true)}
      </div>
      <div className="book-days" id={id} ref={strip} onKeyDown={moveFocus}>
        {days.map((d, i) => {
          const iso = isoDate(d);
          const date = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
          return (
            <button
              key={iso}
              type="button"
              className={['book-day', iso === todayIso ? 'is-today' : '', closedOn(iso) ? 'is-closed' : '']
                .filter(Boolean)
                .join(' ')}
              name={i === stop ? name : undefined}
              tabIndex={i === stop ? 0 : -1}
              aria-pressed={iso === value}
              aria-label={`${WEEKDAY_NAME[d.getDay()]}, ${date}${iso === todayIso ? ', hôm nay' : ''}${closedOn(iso) ? ', studio nghỉ' : ''}`}
              aria-describedby={errorId}
              onClick={() => {
                setActive(i);
                onPick(iso);
              }}
            >
              <span className="book-day-week">{WEEKDAY_SHORT[d.getDay()]}</span>
              <span className="book-day-date">{d.getDate()}</span>
            </button>
          );
        })}
      </div>
      {error ? (
        <span className="field-error" id={errorId}>
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}

// The wished start times of a day, from the studio's opening hours (GET /api/opening-hours, docs/api/02-catalogue.md):
// the date's exception if it has one, else the hours of its day of the week (`null`: closed); from the opening time, a
// whole hour apart, the last at least 30 minutes before closing: the start times of the Admin's proposal form
// (buildStartTimeOptions(openingHours, 60, 30) in ProposalForm.jsx), so the customer wishes for a time the studio
// can propose. A closed date has no time. Null until a day is picked.
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function dayTimes(date, opening) {
  if (!opening || !DATE.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  const exception = (opening.exceptions || []).find((e) => e.date === date);
  const hours = exception
    ? exception.closed
      ? null
      : { open: exception.open, close: exception.close }
    : opening.days?.[DAY_KEYS[new Date(y, m - 1, d).getDay()]] || null;
  const label = exception ? `Ngày ${pad2(d)}/${pad2(m)}/${y}` : WEEKDAY_NAME[new Date(y, m - 1, d).getDay()];
  return {
    date,
    label,
    note: exception ? exception.name : null,
    closed: !hours,
    ...(hours || {}),
    times: hours ? buildStartTimeOptions(hours, 60, 30).map((o) => o.value) : [],
  };
}

const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const TIME_GROUPS = [
  { label: 'Sáng', test: (t) => minutesOf(t) < 12 * 60 },
  { label: 'Chiều', test: (t) => minutesOf(t) >= 12 * 60 && minutesOf(t) < 18 * 60 },
  { label: 'Tối', test: (t) => minutesOf(t) >= 18 * 60 },
];

// The wished time, as the inline variant of An's design's TimePicker: the day's start times in groups (Sáng, Chiều,
// Tối; a group with no time is left out), one picked (the accent fill). When the day is today, the times already past
// are off. One tab stop (the picked time, else the first one open); the arrow keys move to the next open time and pick
// it, wrapping at the ends, as radio buttons do. Before a day is picked, or while the hours load, it says so; if they
// fail, it offers to try again. The design's "any time" box is left out: the contract needs a time (HH:MM).
function HourPicker({ id, label, name, value, day, query, error, onPick }) {
  const clock = useStudioClock();
  const isToday = day?.date === clock.today;
  const past = (t) => isToday && minutesOf(t) <= clock.minutes;
  const grid = useRef(null);
  const times = day?.times || [];
  const picked = times.indexOf(value);
  const firstOpen = times.findIndex((t) => !past(t));
  const stop = picked >= 0 && !past(times[picked]) ? picked : firstOpen;
  const describedBy = [`${id}-hint`, error ? `${id}-error` : null].filter(Boolean).join(' ');

  function move(event) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || stop < 0) return;
    event.preventDefault();
    let next = stop;
    for (let n = 0; n < times.length; n += 1) {
      next = (next + step + times.length) % times.length;
      if (!past(times[next])) break;
    }
    onPick(times[next]);
    grid.current?.querySelectorAll('.book-hour')[next]?.focus();
  }

  let hint = 'Chọn ngày trước để xem các giờ studio mở cửa.';
  if (query.status === 'loading') hint = 'Đang tải giờ mở cửa…';
  else if (day?.closed) hint = `${day.label} studio nghỉ${day.note ? ` (${day.note})` : ''}: chọn ngày khác.`;
  else if (day && firstOpen < 0) hint = 'Hôm nay đã qua hết giờ mở cửa: chọn ngày khác.';
  else if (day) {
    hint = `${day.label} studio mở ${day.open}–${day.close}${day.note ? ` (${day.note})` : ''}. Chọn giờ bạn muốn bắt đầu; studio đề xuất giờ chụp cụ thể khi trả lời.`;
  }

  return (
    <fieldset className="field book-time">
      <legend className="field-label">{label}</legend>
      {query.status === 'error' ? <ErrorState error={query.error} onRetry={query.retry} /> : null}
      {day ? (
        <div className="book-hours" id={id} ref={grid} onKeyDown={move}>
          {TIME_GROUPS.map((g) => {
            const own = times.filter(g.test);
            if (!own.length) return null;
            const titleId = `${id}-${g.label}`;
            return (
              <div key={g.label} className="book-hour-group" role="radiogroup" aria-labelledby={titleId}>
                <p className="book-hour-title" id={titleId}>
                  {g.label} <span>{own.length > 1 ? `${own[0]}–${own[own.length - 1]}` : own[0]}</span>
                </p>
                <div className="book-hour-grid">
                  {own.map((time) => {
                    const i = times.indexOf(time);
                    return (
                      <button
                        key={time}
                        type="button"
                        role="radio"
                        className="book-hour"
                        aria-checked={time === value}
                        aria-label={past(time) ? `${time}, đã qua` : undefined}
                        aria-describedby={describedBy}
                        disabled={past(time)}
                        name={i === stop ? name : undefined}
                        tabIndex={i === stop ? 0 : -1}
                        onClick={() => onPick(time)}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
      <span className="field-hint" id={`${id}-hint`}>
        {hint}
      </span>
      {error ? (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}

// The booking request's fields, in the API's names (docs/api/03-conversations.md), and the field each error focuses.
const REQUEST_KEYS = [
  'request.serviceId',
  'request.packageId',
  'request.date',
  'request.time',
  'request.people',
  'picked',
  'costumeId',
  'request.extras',
  'costumeSizes',
];

// One line for the attached request's chip: service · day/month time · people · how many extras · how many costumes.
function requestSummary(v, service, extrasList) {
  const [, month, day] = v['request.date'].split('-');
  const count = Object.values(v.picked).filter(Boolean).length;
  const costume = v.costumeId && v.picked[v.costumeId] ? extrasList?.find((e) => e.id === v.costumeId) : null;
  const costumes = costumeLines(v, costume).reduce((a, x) => a + x.quantity, 0);
  return [
    service?.name,
    `${day}/${month} ${v['request.time']}`,
    `${v['request.people']} người`,
    count ? `+${count} dịch vụ` : null,
    costumes ? `${costumes} áo` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// The estimate at the foot of the booking form, from GET /api/services only: the package's price, times the people
// for a per-person package (computeDraftPricing, the rule of docs/api/05-bookings.md); extras cost nothing (product
// owners, 02-catalogue.md). With no package yet, the service's "from" price. A quiet line, and the amount under it; the
// number of people is named only where the price depends on it.
function estimateOf(service, packageId, people) {
  if (!service) return { note: 'Chọn dịch vụ để xem giá tham khảo.' };
  const pkg = service.packages.find((p) => p.id === packageId);
  const pricing = computeDraftPricing(pkg, people);
  if (pricing) {
    const count = Math.max(1, Number.parseInt(people, 10) || 1);
    return {
      note: pkg.priceUnit === 'người' ? `Tạm tính · ${count} người` : 'Tạm tính',
      amount: formatVND(pricing.total),
    };
  }
  return {
    note: 'Chọn gói để xem tạm tính.',
    amount: `Từ ${formatVND(service.priceFrom)}${service.priceUnit ? `/${service.priceUnit}` : ''}`,
  };
}

// Where the booking form is a sheet over the page: up to 768 px wide (An's design), and on a screen up to 600 px tall (a
// phone on its side), where a tray inside the chat panel has no room for a field. chat.css has the same query.
const SHEET = '(max-width: 768px), (max-height: 600px)';

// Whether a press at this point of the page is outside the box: on the dim backdrop, which belongs to the dialog.
function outsideOf(box, event) {
  const r = box.getBoundingClientRect();
  return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
}

// Whether Esc is for a list that is open in this field (a select styled by the page, chat.css): it closes the list only.
function listIsOpen(target) {
  const select = target.closest('select');
  return Boolean(select && CSS.supports('selector(:open)') && select.matches(':open'));
}

// Step G3, the customer's side: their conversations with the studio, and sending a message, a booking request (service,
// package, preferred date and time, how many people, make-up, a costume by model and size), or both; the note above the
// form says which conversation will receive it (destinationOf above).
// A package chosen on the home page arrives in the router's state, never in the URL.
// Two views, as the design's list and chat screens: /tu-van (`view` "list") and /tu-van/moi (`view` "new"). From
// 1280 px both show the list on the left and the panel for a new message on the right. Below 1280 px /tu-van shows
// only the list (the new message is one tap away, on the round button in the list's head), and /tu-van/moi only the
// panel, with the link back to the list. A package chosen on the home page opens the panel even on /tu-van.
// The booking request is attached to the message, as the Minimal Soft UI design's BookingForm: the note button by the
// message box opens the form, one <dialog> with two frames (SHEET above): a modal sheet at the foot of the screen, or a
// tray in the panel, above the message row; "Xong" checks it and folds it into a chip in the composer, with edit and
// remove; the send button sends the text and the request together.
export default function Conversations({ view = 'list' }) {
  const location = useLocation();
  const navigate = useNavigate();
  const chosen = location.state || {};
  const isNew = view === 'new' || Boolean(chosen.serviceId);
  // Below 1280 px the list screen has no panel at all (not a hidden one), so its fields are not in the page.
  const wide = useMediaQuery('(min-width: 1280px)');
  const hasPanel = isNew || wide;
  const sheet = useMediaQuery(SHEET);
  const list = useApi('/conversations');
  const services = useApi('/services');
  const extras = useApi('/extras');
  const openingHours = useApi('/opening-hours');
  const clock = useStudioClock();
  // The booking form: open or not, whether "Xong" was pressed once (its messages show from then), and the values it
  // had when opened, so "Huỷ" puts them back. A package from the home page opens it at once, and so does the note
  // button of an open conversation (router state `openBooking`, a flag only, never booking data).
  const [bookOpen, setBookOpen] = useState(Boolean(chosen.serviceId || chosen.openBooking));
  const [bookTried, setBookTried] = useState(false);
  // Leaving the form with something typed in it asks first, in the form's foot.
  const [asking, setAsking] = useState(false);
  const pressedOutside = useRef(false);
  const keepButton = useRef(null);
  const snapshot = useRef(null);
  const bookButton = useRef(null);
  const formArea = useRef(null);

  const initial = {
    text: '',
    withRequest: false,
    'request.serviceId': chosen.serviceId || '',
    'request.packageId': '',
    'request.date': '',
    'request.time': '',
    'request.people': '1',
    picked: {},
    costumeId: '',
    'request.extras': '',
    costumeSizes: {},
  };
  const form = useForm({
    initial,
    validate,
    onSubmit: async (values) => {
      const conversation = await api('/conversations', { method: 'POST', body: bodyOf(values, extras.data) });
      navigate(`/tu-van/${conversation.id}`);
    },
  });

  const v = form.values;
  const box = useChatBox(v.text);
  const service = services.data?.find((s) => s.id === v['request.serviceId']);
  const target = list.status === 'ready' ? destinationOf(list.data, v.withRequest) : null;
  // Something to send: a message, or an attached booking request (which may go without one). Until then the button is
  // the soft amber one, still pressable, so an empty send shows the form's message.
  const ready = Boolean(v.text.trim()) || v.withRequest;
  const requestErrors = validateRequest(v);
  // A field's props in the booking form: its message shows once "Xong" or the send was pressed, or when the API gave one.
  const rfield = (name) => ({
    ...form.field(name),
    error: form.errors[name] || (bookTried ? requestErrors[name] : undefined),
  });
  const apiRequestError = v.withRequest ? Object.keys(form.errors).find((k) => k.startsWith('request.')) : null;

  // The form's <dialog>: modal as a sheet (the page behind is dimmed and out of reach, the focus stays inside), not modal
  // as a tray. When the width crosses from one to the other the same element is shown again the other way, so its fields
  // keep their values, and the field in use keeps the focus; when it opens, the focus goes to its first field.
  useEffect(() => {
    const dialog = formArea.current;
    if (!bookOpen || !hasPanel || !dialog) return undefined;
    const held = dialog.open && dialog.contains(document.activeElement) ? document.activeElement : null;
    if (dialog.open) dialog.close();
    if (sheet) dialog.showModal();
    else dialog.show();
    const frame = requestAnimationFrame(() => (held || dialog.querySelector('select, input'))?.focus());
    return () => cancelAnimationFrame(frame);
  }, [bookOpen, hasPanel, sheet]);

  // The question takes the focus, and gives it back to where it was when the answer is to go on.
  useEffect(() => {
    if (!asking) return undefined;
    const dialog = formArea.current;
    const from = document.activeElement;
    keepButton.current?.focus();
    return () => {
      if (!dialog?.isConnected) return;
      const back = dialog.contains(from) && from !== dialog && from.isConnected;
      (back ? from : dialog.querySelector('.book-cancel'))?.focus();
    };
  }, [asking]);

  // The form is part of the new conversation's screen: opened from the panel of /tu-van (from 1280 px), it moves there,
  // so a narrower window (a tablet turned) still has the panel and what was typed.
  function openBooking() {
    snapshot.current = Object.fromEntries(['withRequest', ...REQUEST_KEYS].map((k) => [k, v[k]]));
    if (!isNew) navigate('/tu-van/moi');
    setBookOpen(true);
  }

  // The dialog is closed here, while it is still in the page: a modal one leaves the rest of the page out of reach until
  // then. The focus goes back to the button that opened it.
  function closeBooking() {
    setAsking(false);
    setBookOpen(false);
    formArea.current?.close();
    bookButton.current?.focus();
  }

  // The values the form had when it was opened (from the home page, or from a conversation, those it started with).
  function cancelBooking() {
    const saved = snapshot.current || initial;
    ['withRequest', ...REQUEST_KEYS].forEach((k) => form.setValue(k, saved[k]));
    setBookTried(false);
    closeBooking();
  }

  // Huỷ, ✕, Esc, the backdrop and the note button: at once when nothing was changed, else after a question.
  function leaveBooking() {
    const saved = snapshot.current || initial;
    const changed = REQUEST_KEYS.some((k) => JSON.stringify(v[k]) !== JSON.stringify(saved[k]));
    if (!changed) cancelBooking();
    else if (asking) keepButton.current?.focus();
    else setAsking(true);
  }

  function bookingKey(event) {
    if (event.key === 'Escape') {
      if (listIsOpen(event.target)) return;
      event.preventDefault();
      if (asking) setAsking(false);
      else leaveBooking();
    } else if (event.key === 'Enter' && event.target.matches('input')) {
      // Enter in a box of this form is "Xong", not the sending of the message around it.
      event.preventDefault();
      finishBooking();
    }
  }

  // "Xong": the request's checks; on an error the form stays open with the focus on the first wrong field.
  function finishBooking() {
    setBookTried(true);
    setAsking(false);
    const first = Object.keys(requestErrors)[0];
    if (first) {
      formArea.current?.querySelector(`[name="${first}"]`)?.focus();
      return;
    }
    form.setValue('withRequest', true);
    closeBooking();
  }

  function removeBooking() {
    form.setValue('withRequest', false);
    setBookTried(false);
    bookButton.current?.focus();
  }

  // A day picked on the strip; a time picked before stays only if that day offers it and it has not passed (the day's
  // hours may differ from day to day, or the studio may be closed), else it is cleared and the field asks again.
  function pickDate(iso) {
    form.setValue('request.date', iso);
    const time = v['request.time'];
    const next = dayTimes(iso, openingHours.data);
    const gone = iso === clock.today && TIME.test(time) && minutesOf(time) <= clock.minutes;
    if (time && (!next || !next.times.includes(time) || gone)) form.setValue('request.time', '');
  }

  // A costume size's count, 0 to 200, from its − and + buttons.
  function stepSize(size, delta) {
    const now = Number.parseInt(v.costumeSizes[size], 10) || 0;
    form.setValue('costumeSizes', { ...v.costumeSizes, [size]: String(Math.min(200, Math.max(0, now + delta))) });
  }

  function stepPeople(delta) {
    const now = Number.parseInt(v['request.people'], 10) || 1;
    form.setValue('request.people', String(Math.min(200, Math.max(1, now + delta))));
  }

  const people = rfield('request.people');
  const sizeError = rfield('costumeSizes').error;
  const totalCostumes = Object.values(v.costumeSizes).reduce((a, n) => a + (Number.parseInt(n, 10) || 0), 0);
  const peopleDescribedBy =
    [service?.priceUnit ? 'new-people-hint' : null, people.error ? 'new-people-error' : null]
      .filter(Boolean)
      .join(' ') || undefined;

  const bookingFields = (
    <div className="book-form-body">
      {services.status === 'error' ? (
        <ErrorState error={services.error} onRetry={services.retry} />
      ) : (
        <div className="field-row">
          <SelectField
            id="new-service"
            label={
              <>
                Dịch vụ
                <Required />
              </>
            }
            aria-required="true"
            {...rfield('request.serviceId')}
            onChange={(e) => {
              form.setValue('request.serviceId', e.target.value);
              form.setValue('request.packageId', '');
            }}
          >
            <option value="">Chọn dịch vụ</option>
            {(services.data || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="new-package"
            label={
              <>
                Gói <span className="book-optional">(không bắt buộc)</span>
              </>
            }
            {...rfield('request.packageId')}
          >
            <option value="">Chưa chọn gói</option>
            {(service?.packages || []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}: {formatVND(p.price)}
                {p.priceUnit ? `/${p.priceUnit}` : ''}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <DateStrip
        id="new-date"
        label={
          <>
            Ngày muốn chụp
            <Required />
          </>
        }
        name="request.date"
        value={v['request.date']}
        error={rfield('request.date').error}
        onPick={pickDate}
        closedOn={(iso) => Boolean(dayTimes(iso, openingHours.data)?.closed)}
      />
      <HourPicker
        id="new-time"
        label={
          <>
            Giờ muốn chụp
            <Required />
          </>
        }
        name="request.time"
        value={v['request.time']}
        day={dayTimes(v['request.date'], openingHours.data)}
        query={openingHours}
        error={rfield('request.time').error}
        onPick={(time) => form.setValue('request.time', time)}
      />
      <div className="field-row">
        {/* The number of people with − and + beside it (48 px each). A text box for digits (inputMode numeric), not a
          number box: no spinner inside it and no change on a mouse wheel; validate() checks 1 to 200. */}
        <p className="field">
          <label className="field-label" htmlFor="new-people">
            Số người
          </label>
          <span className="book-stepper">
            <button type="button" className="book-step" aria-label="Bớt một người" onClick={() => stepPeople(-1)}>
              −
            </button>
            <input
              className="input"
              id="new-people"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={3}
              autoComplete="off"
              name={people.name}
              value={people.value}
              onChange={people.onChange}
              aria-invalid={people.error ? 'true' : undefined}
              aria-describedby={peopleDescribedBy}
            />
            <button type="button" className="book-step" aria-label="Thêm một người" onClick={() => stepPeople(1)}>
              +
            </button>
          </span>
          {service?.priceUnit ? (
            <span className="field-hint" id="new-people-hint">
              Giá tính theo {service.priceUnit}: nhập số ước lượng, studio xác nhận lại.
            </span>
          ) : null}
          {people.error ? (
            <span className="field-error" id="new-people-error">
              {people.error}
            </span>
          ) : null}
        </p>
      </div>
      <fieldset className="request-extras">
        <legend>Dịch vụ thêm</legend>
        {extras.status === 'error' ? <ErrorState error={extras.error} onRetry={extras.retry} /> : null}
        <div className="book-choices">
          {(extras.data || []).map((extra) => (
            <div
              key={extra.id}
              className={v.picked[extra.id] ? 'extra-option book-choice is-picked' : 'extra-option book-choice'}
            >
              <CheckField
                id={`new-extra-${extra.id}`}
                label={extra.name}
                name={`extra-${extra.id}`}
                checked={Boolean(v.picked[extra.id])}
                aria-describedby={`new-extra-${extra.id}-note`}
                onChange={(e) => {
                  form.setValue('picked', { ...v.picked, [extra.id]: e.target.checked });
                  if (extra.kind === 'costume') form.setValue('costumeId', extra.id);
                }}
              />
              <span className="field-hint" id={`new-extra-${extra.id}-note`}>
                {extra.note}
              </span>
              {extra.kind === 'costume' && v.picked[extra.id] ? (
                <>
                  <SelectField
                    id="new-model"
                    label="Mẫu trang phục"
                    {...rfield('request.extras')}
                    onChange={(e) => {
                      form.setValue('request.extras', e.target.value);
                      form.setValue('costumeSizes', {});
                    }}
                  >
                    <option value="">Chọn mẫu</option>
                    {extra.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </SelectField>
                  {/* How many of each size, as the API takes them (03-conversations.md): one model, 0 to 200 a size,
                      no more costumes than people. Each size a labelled box between − and + (48 px). */}
                  {extra.models.find((m) => m.id === v['request.extras']) ? (
                    <fieldset
                      className="book-sizes"
                      aria-describedby={sizeError ? 'new-sizes-hint new-sizes-error' : 'new-sizes-hint'}
                    >
                      <legend className="field-label">Số áo theo size</legend>
                      <div className="book-sizes-grid">
                        {extra.models
                          .find((m) => m.id === v['request.extras'])
                          .sizes.map((size, i) => (
                            <p className="field" key={size}>
                              <label className="field-label" htmlFor={`new-size-${size}`}>
                                Size {size}
                              </label>
                              <span className="book-stepper">
                                <button
                                  type="button"
                                  className="book-step"
                                  aria-label={`Bớt một áo size ${size}`}
                                  onClick={() => stepSize(size, -1)}
                                >
                                  −
                                </button>
                                <input
                                  className="input"
                                  id={`new-size-${size}`}
                                  type="text"
                                  inputMode="numeric"
                                  pattern="[0-9]*"
                                  maxLength={3}
                                  autoComplete="off"
                                  name={i === 0 ? 'costumeSizes' : undefined}
                                  value={v.costumeSizes[size] ?? ''}
                                  placeholder="0"
                                  aria-invalid={sizeError ? 'true' : undefined}
                                  onChange={(e) =>
                                    form.setValue('costumeSizes', { ...v.costumeSizes, [size]: e.target.value })
                                  }
                                />
                                <button
                                  type="button"
                                  className="book-step"
                                  aria-label={`Thêm một áo size ${size}`}
                                  onClick={() => stepSize(size, 1)}
                                >
                                  +
                                </button>
                              </span>
                            </p>
                          ))}
                      </div>
                      <span className="field-hint" id="new-sizes-hint">
                        Tổng {totalCostumes} áo cho {v['request.people'] || 0} người; có thể ít hơn số người. Studio xác
                        nhận lại khi tư vấn.
                      </span>
                      {sizeError ? (
                        <span className="field-error" id="new-sizes-error">
                          {sizeError}
                        </span>
                      ) : null}
                    </fieldset>
                  ) : null}
                </>
              ) : null}
            </div>
          ))}
        </div>
      </fieldset>
      <p className="field-hint">Giá tham khảo: giá chốt được ghi trên booking sau khi tư vấn.</p>
    </div>
  );

  const bookingHead = (
    <div className="book-form-head">
      <h3 className="book-form-title" id="book-form-title">
        <Icon name="calendar" />
        Yêu cầu đặt lịch
      </h3>
      <button type="button" className="book-close" aria-label="Đóng, không lưu thay đổi" onClick={leaveBooking}>
        <Icon name="close" />
      </button>
    </div>
  );

  const estimate = estimateOf(service, v['request.packageId'], v['request.people']);
  // The question keeps the foot's place and shape: "Nhập tiếp" sits where Huỷ was, so a double press never discards.
  const bookingFoot = asking ? (
    <div className="book-form-foot" role="group" aria-labelledby="book-ask">
      <p className="book-ask" id="book-ask">
        {v.withRequest ? 'Bỏ thay đổi vừa nhập?' : 'Bỏ yêu cầu đang nhập?'}
      </p>
      <div className="book-actions">
        <Button key="keep" variant="secondary" ref={keepButton} onClick={() => setAsking(false)}>
          Nhập tiếp
        </Button>
        <Button key="drop" onClick={cancelBooking}>
          {v.withRequest ? 'Bỏ thay đổi' : 'Bỏ yêu cầu'}
        </Button>
      </div>
    </div>
  ) : (
    <div className="book-form-foot">
      <p className="book-estimate">
        <span>{estimate.note}</span>
        {estimate.amount ? <strong>{estimate.amount}</strong> : null}
      </p>
      <div className="book-actions">
        <Button key="cancel" variant="secondary" className="book-cancel" onClick={leaveBooking}>
          Huỷ
        </Button>
        <Button key="done" className="book-done" onClick={finishBooking}>
          {sheet ? 'Xong · đính kèm vào tin nhắn' : 'Xong'}
        </Button>
      </div>
    </div>
  );

  return (
    <CustomerLayout title="Hội thoại với studio: GradStudio" variant="workspace">
      {isNew ? (
        <p className="back-link conv-back">
          <Link to="/tu-van">‹ Tất cả hội thoại</Link>
        </p>
      ) : null}
      <h1 className="page-title">Hội thoại với studio</h1>

      {/* From 1280 px: the conversations on the left, a chat panel on the right. With no conversation open, the panel
          greets the customer; the booking form opens above the message row. */}
      <div className={isNew ? 'conv-workspace is-detail' : 'conv-workspace is-list'}>
        <ConversationList query={list} isNew={isNew} />

        {hasPanel ? (
          <section className="conv-thread conv-new" aria-labelledby="new-conversation">
            <div className="conv-thread-head">
              <h2 className="conv-thread-title" id="new-conversation">
                Hội thoại với GradStudio
              </h2>
              {list.status === 'ready' && Array.isArray(list.data) ? (
                <p className="conv-destination" id="conv-destination">
                  {destinationNote(target, v.withRequest)}
                </p>
              ) : null}
            </div>
            <div className="conv-thread-messages conv-greeting">
              <p>
                Chào bạn! Nhắn cho studio điều bạn muốn hỏi về buổi chụp, hoặc bấm nút ghi chú cạnh ô nhập để gửi kèm
                yêu cầu đặt lịch: dịch vụ, ngày và giờ bạn muốn chụp.
              </p>
            </div>
            <form className="chat-form conv-compose" noValidate onSubmit={form.handleSubmit}>
              {form.formError ? (
                <p className="form-error" role="alert">
                  {form.formError}
                </p>
              ) : null}
              {bookOpen ? (
                <dialog
                  className="book-form"
                  id="book-form"
                  aria-labelledby="book-form-title"
                  ref={formArea}
                  onKeyDown={bookingKey}
                  onCancel={(e) => {
                    // A phone's Back gesture asks a modal dialog to close; Esc is handled by bookingKey.
                    if (e.target !== e.currentTarget) return;
                    e.preventDefault();
                    leaveBooking();
                  }}
                  onClose={(e) => {
                    // Closed by the browser alone (a second Back gesture cannot be refused): shown again, so what was
                    // typed is not lost without the question. After a close made by this page, the dialog is either
                    // shown in its other frame or gone.
                    const dialog = e.currentTarget;
                    if (dialog.open || !dialog.isConnected) return;
                    dialog.showModal();
                    leaveBooking();
                  }}
                  onPointerDown={(e) => {
                    pressedOutside.current = e.target === e.currentTarget && outsideOf(e.currentTarget, e);
                  }}
                  onClick={(e) => {
                    // The backdrop, pressed and released there: a drag that starts in the form does not close it.
                    const away = e.target === e.currentTarget && outsideOf(e.currentTarget, e);
                    if (away && pressedOutside.current) leaveBooking();
                    pressedOutside.current = false;
                  }}
                >
                  <span className="book-grab" aria-hidden="true" />
                  {bookingHead}
                  {bookingFields}
                  {bookingFoot}
                </dialog>
              ) : null}
              {v.withRequest && !bookOpen ? (
                <div className="book-chip" role="group" aria-label="Yêu cầu đặt lịch đính kèm">
                  <span className="book-chip-icon">
                    <Icon name="calendar" />
                  </span>
                  <span className="book-chip-text">
                    <strong>Yêu cầu đặt lịch</strong>
                    <span>{requestSummary(v, service, extras.data)}</span>
                    {apiRequestError ? <span className="field-error">{form.errors[apiRequestError]}</span> : null}
                  </span>
                  <button
                    type="button"
                    className="book-chip-btn"
                    aria-label="Sửa yêu cầu đặt lịch"
                    onClick={openBooking}
                  >
                    <Icon name="edit" />
                  </button>
                  <button
                    type="button"
                    className="book-chip-btn"
                    aria-label="Gỡ yêu cầu đặt lịch"
                    onClick={removeBooking}
                  >
                    <Icon name="close" />
                  </button>
                </div>
              ) : null}
              {/* The label above, then the note button, the box and the send button on one row. */}
              <div className="chat-composer-row">
                <TextField
                  id="new-text"
                  as="textarea"
                  rows={1}
                  label="Tin nhắn cho studio"
                  placeholder="Kể buổi chụp bạn muốn, ngày nào, đi mấy người."
                  {...form.field('text')}
                  ref={box.ref}
                  onKeyDown={box.onKeyDown}
                />
                {/* It opens the form, a <dialog> in both frames; as a tray the button stays in reach and closes it. */}
                <button
                  type="button"
                  className="book-btn"
                  ref={bookButton}
                  aria-label={v.withRequest ? 'Sửa yêu cầu đặt lịch' : 'Thêm yêu cầu đặt lịch'}
                  aria-haspopup="dialog"
                  aria-expanded={bookOpen}
                  aria-controls={bookOpen ? 'book-form' : undefined}
                  onClick={bookOpen ? leaveBooking : openBooking}
                >
                  <Icon name="note" />
                  <span className="send-tip" aria-hidden="true">
                    Yêu cầu đặt lịch
                  </span>
                </button>
                <Button
                  className={ready ? 'send-btn send-icon-btn' : 'send-btn send-icon-btn is-idle'}
                  aria-label={form.busy ? 'Đang gửi tin nhắn' : 'Gửi cho studio'}
                  {...form.submitProps}
                >
                  <Icon name="send" />
                  <span className="send-tip" aria-hidden="true">
                    {form.busy ? 'Đang gửi…' : 'Gửi cho studio'}
                  </span>
                </Button>
              </div>
            </form>
          </section>
        ) : null}
      </div>
    </CustomerLayout>
  );
}
