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
import useMediaQuery from '../components/useMediaQuery.js';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { formatVND } from '../utils/money.js';
import { formatMoment } from '../utils/moment.js';
import { computeDraftPricing } from '../utils/pricing.js';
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
  if (v.costumeId && v.picked[v.costumeId] && (!v['request.extras'] || !v.costumeSize)) {
    errors['request.extras'] = 'Chọn mẫu và size trang phục.';
  }
  return errors;
}

function validate(v) {
  const errors = {};
  if (!v.text.trim() && !v.withRequest) errors.text = 'Nhập tin nhắn hoặc gửi yêu cầu đặt lịch.';
  else if (v.text.length > 1000) errors.text = 'Tin nhắn tối đa 1000 ký tự.';
  return v.withRequest ? { ...errors, ...validateRequest(v) } : errors;
}

// The extras picked, from the list the API gave: a costume also sends its model and size.
function bodyOf(v) {
  const body = {};
  if (v.text.trim()) body.text = v.text.trim();
  if (v.withRequest) {
    const extras = Object.keys(v.picked)
      .filter((id) => v.picked[id])
      .map((id) =>
        id === v.costumeId ? { extraId: id, modelId: v['request.extras'], size: v.costumeSize } : { extraId: id },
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
                    <span className="conv-link-text">{c.lastMessage.text}</span>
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

// The week (0 = today and the six days after it) that holds a YYYY-MM-DD value; 0 for none or a past day.
function weekHolding(value, today) {
  if (!DATE.test(value)) return 0;
  const [y, m, d] = value.split('-').map(Number);
  const days = Math.round((new Date(y, m - 1, d) - today) / 86400000);
  return days < 0 ? 0 : Math.floor(days / 7);
}

// "Tháng 12, 2026", or "Tháng 12, 2026 – Tháng 1, 2027" when the week runs into the next month.
function monthLabel(first, last) {
  const one = (d) => `Tháng ${d.getMonth() + 1}, ${d.getFullYear()}`;
  return first.getMonth() === last.getMonth() ? one(first) : `${one(first)} – ${one(last)}`;
}

// The preferred day, as An's SlotPicker design draws it: the month, the previous and next week, and seven days from
// today, the chosen one filled. Only the date strip: the design's open times, "almost full" and "fully booked" days
// need the studio's calendar, which a customer cannot read (docs/api/04-schedule.md and 10-admin.md are for the Admin
// and the Superadmin), so no day is marked or blocked and the time stays its own box. Written for this project, not
// copied from the design's source. The days are one tab stop: the arrow keys, Home and End move between them, Enter or
// Space picks one. The tab stop carries the field's name, so a check that fails puts the focus on it.
function DateStrip({ id, label, name, value, error, onPick }) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [week, setWeek] = useState(() => weekHolding(value, today));
  const [active, setActive] = useState(null);
  const strip = useRef(null);
  const days = Array.from({ length: 7 }, (_, i) => dayAfter(today, week * 7 + i));
  const picked = days.findIndex((d) => isoDate(d) === value);
  const stop = active ?? (picked >= 0 ? picked : 0);
  const errorId = error ? `${id}-error` : undefined;

  function showWeek(next) {
    setWeek(next);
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

  return (
    <fieldset className="field book-date">
      <legend className="field-label">{label}</legend>
      <div className="book-date-head">
        <p className="book-date-month" aria-live="polite">
          {monthLabel(days[0], days[6])}
        </p>
        <button
          type="button"
          className="book-step book-date-nav"
          aria-label="Tuần trước"
          aria-disabled={week === 0 ? 'true' : undefined}
          onClick={() => week > 0 && showWeek(week - 1)}
        >
          <Icon name="chevron-left" />
        </button>
        <button
          type="button"
          className="book-step book-date-nav"
          aria-label="Tuần sau"
          onClick={() => showWeek(week + 1)}
        >
          <Icon name="chevron-right" />
        </button>
      </div>
      <div className="book-days" id={id} ref={strip} onKeyDown={moveFocus}>
        {days.map((d, i) => {
          const iso = isoDate(d);
          return (
            <button
              key={iso}
              type="button"
              className="book-day"
              name={i === stop ? name : undefined}
              tabIndex={i === stop ? 0 : -1}
              aria-pressed={iso === value}
              aria-label={`${WEEKDAY_NAME[d.getDay()]}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`}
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
  'costumeSize',
];

// One line for the attached request's chip: service · day/month time · people · how many extras.
function requestSummary(v, service) {
  const [, month, day] = v['request.date'].split('-');
  const count = Object.values(v.picked).filter(Boolean).length;
  return [
    service?.name,
    `${day}/${month} ${v['request.time']}`,
    `${v['request.people']} người`,
    count ? `+${count} dịch vụ` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// The estimate at the foot of the booking form, from GET /api/services only: the package's price, times the people
// for a per-person package (computeDraftPricing, the rule of docs/api/05-bookings.md); extras cost nothing (product
// owners, 02-catalogue.md). With no package yet, the service's "from" price.
function estimateOf(service, packageId, people) {
  if (!service) return 'Chọn dịch vụ để xem giá tham khảo.';
  const pkg = service.packages.find((p) => p.id === packageId);
  const pricing = computeDraftPricing(pkg, people);
  if (pricing) return `Tạm tính: ${formatVND(pricing.total)}`;
  return `Từ ${formatVND(service.priceFrom)}${service.priceUnit ? `/${service.priceUnit}` : ''}: chọn gói để xem tạm tính.`;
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
// message box opens the form (a tray above the message row from 1280 px, a bottom sheet below); "Xong" checks it and
// folds it into a chip in the composer, with edit and remove; the send button sends the text and the request together.
export default function Conversations({ view = 'list' }) {
  const location = useLocation();
  const navigate = useNavigate();
  const chosen = location.state || {};
  const isNew = view === 'new' || Boolean(chosen.serviceId);
  // Below 1280 px the list screen has no panel at all (not a hidden one), so its fields are not in the page.
  const wide = useMediaQuery('(min-width: 1280px)');
  const list = useApi('/conversations');
  const services = useApi('/services');
  const extras = useApi('/extras');
  // The booking form: open or not, whether "Xong" was pressed once (its messages show from then), and the values it
  // had when opened, so "Huỷ" puts them back. A package from the home page opens it at once, and so does the note
  // button of an open conversation (router state `openBooking`, a flag only, never booking data).
  const [bookOpen, setBookOpen] = useState(Boolean(chosen.serviceId || chosen.openBooking));
  const [bookTried, setBookTried] = useState(false);
  const snapshot = useRef(null);
  const bookButton = useRef(null);
  const formArea = useRef(null);
  const sheet = useRef(null);

  const form = useForm({
    initial: {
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
      costumeSize: '',
    },
    validate,
    onSubmit: async (values) => {
      const conversation = await api('/conversations', { method: 'POST', body: bodyOf(values) });
      navigate(`/tu-van/${conversation.id}`);
    },
  });

  const v = form.values;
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

  // Below 1280 px the form is a modal bottom sheet (<dialog>): it keeps the focus inside and Esc closes it
  // (closeBooking puts the focus back on the note button).
  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [bookOpen, wide]);

  // From 1280 px the form is a tray in the panel: on opening, the focus goes to its first field.
  useEffect(() => {
    if (!bookOpen || !wide) return undefined;
    const frame = requestAnimationFrame(() => formArea.current?.querySelector('select, input')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [bookOpen, wide]);

  function openBooking() {
    snapshot.current = Object.fromEntries(['withRequest', ...REQUEST_KEYS].map((k) => [k, v[k]]));
    setBookOpen(true);
  }

  // The sheet is closed here, while it is still in the page: removed first, it would leave the focus on <body>. Then
  // the focus goes back to the note button.
  function closeBooking() {
    if (sheet.current?.open) sheet.current.close();
    setBookOpen(false);
    bookButton.current?.focus();
  }

  function cancelBooking() {
    const saved = snapshot.current;
    if (saved) Object.entries(saved).forEach(([k, value]) => form.setValue(k, value));
    setBookTried(false);
    closeBooking();
  }

  // "Xong": the request's checks; on an error the form stays open with the focus on the first wrong field.
  function finishBooking() {
    setBookTried(true);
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

  function stepPeople(delta) {
    const now = Number.parseInt(v['request.people'], 10) || 1;
    form.setValue('request.people', String(Math.min(200, Math.max(1, now + delta))));
  }

  const people = rfield('request.people');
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
            label="Dịch vụ"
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
          <SelectField id="new-package" label="Gói (không bắt buộc)" {...rfield('request.packageId')}>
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
        label="Ngày muốn chụp"
        name="request.date"
        value={v['request.date']}
        error={rfield('request.date').error}
        onPick={(iso) => form.setValue('request.date', iso)}
      />
      <div className="field-row">
        <TextField id="new-time" type="time" label="Giờ muốn chụp" {...rfield('request.time')} />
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
                <div className="field-row">
                  <SelectField id="new-model" label="Mẫu trang phục" {...rfield('request.extras')}>
                    <option value="">Chọn mẫu</option>
                    {extra.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField id="new-size" label="Size" {...rfield('costumeSize')}>
                    <option value="">Chọn size</option>
                    {(extra.models.find((m) => m.id === v['request.extras'])?.sizes || []).map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </SelectField>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </fieldset>
    </div>
  );

  const bookingHead = (
    <div className="book-form-head">
      <h3 className="book-form-title" id="book-form-title">
        Yêu cầu đặt lịch
      </h3>
      <button type="button" className="book-close" aria-label="Đóng, không lưu thay đổi" onClick={cancelBooking}>
        <Icon name="close" />
      </button>
    </div>
  );

  const bookingFoot = (
    <div className="book-form-foot">
      <p className="book-estimate">
        <strong>{estimateOf(service, v['request.packageId'], v['request.people'])}</strong>
        <span>Giá tham khảo: giá chốt được ghi trên booking sau khi tư vấn.</span>
      </p>
      <div className="book-actions">
        <Button variant="secondary" onClick={cancelBooking}>
          Huỷ
        </Button>
        <Button onClick={finishBooking}>Xong</Button>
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

        {isNew || wide ? (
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
            {bookOpen && wide ? null : (
              <div className="conv-thread-messages conv-greeting">
                <p>
                  Chào bạn! Nhắn cho studio điều bạn muốn hỏi về buổi chụp, hoặc bấm nút ghi chú cạnh ô nhập để gửi kèm
                  yêu cầu đặt lịch: dịch vụ, ngày và giờ bạn muốn chụp.
                </p>
              </div>
            )}
            <form className="chat-form conv-compose" noValidate onSubmit={form.handleSubmit}>
              {form.formError ? (
                <p className="form-error" role="alert">
                  {form.formError}
                </p>
              ) : null}
              {bookOpen && wide ? (
                <section
                  className="book-tray"
                  id="book-form"
                  aria-labelledby="book-form-title"
                  ref={formArea}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelBooking();
                  }}
                >
                  {bookingHead}
                  {bookingFields}
                  {bookingFoot}
                </section>
              ) : null}
              {bookOpen && !wide ? (
                <dialog
                  className="book-sheet"
                  id="book-form"
                  aria-labelledby="book-form-title"
                  ref={(el) => {
                    sheet.current = el;
                    formArea.current = el;
                  }}
                  onCancel={(e) => {
                    e.preventDefault();
                    cancelBooking();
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
                    <span>{requestSummary(v, service)}</span>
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
                  hint="Kể buổi chụp bạn muốn, ngày nào, đi mấy người."
                  {...form.field('text')}
                />
                <button
                  type="button"
                  className="book-btn"
                  ref={bookButton}
                  aria-label={v.withRequest ? 'Sửa yêu cầu đặt lịch' : 'Thêm yêu cầu đặt lịch'}
                  aria-expanded={bookOpen}
                  aria-controls={bookOpen ? 'book-form' : undefined}
                  aria-haspopup={wide ? undefined : 'dialog'}
                  onClick={bookOpen ? cancelBooking : openBooking}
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
