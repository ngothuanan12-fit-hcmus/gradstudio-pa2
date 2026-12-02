import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import CheckField from '../components/CheckField.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import GalleryStepper from '../components/GalleryStepper.jsx';
import useMediaQuery from '../components/useMediaQuery.js';
import Icon from '../components/Icon.jsx';
import PreviewImage from '../components/PreviewImage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import useAction from '../forms/useAction.js';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { formatVND } from '../utils/money.js';
import { formatMoment, vnDate } from '../utils/moment.js';
import { BOOKING_TONE } from '../utils/status.js';
import '../styles/gallery.css';

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// The whole page runs on one phase. What the API says gives the phase; `pending` is a request in flight (paying,
// receiving). The table says which events each phase accepts; any other event is ignored.
//   selecting → (SAVE) awaiting_payment → (PAY) paying → [payment page] → awaiting_delivery → [studio adds the link]
//   → ready → (RECEIVE) receiving → received.  A change of the photos in awaiting_payment goes back to selecting.
// The choice is from 1 to the package's number of photos and is locked by the 70% payment, not before it
// (docs/api/09-gallery.md, the product owners' answer).
const EVENTS = {
  closed: [],
  selecting: ['TOGGLE', 'SAVE'],
  awaiting_payment: ['TOGGLE', 'SAVE', 'CONFIRM', 'PAY'],
  paying: [],
  awaiting_delivery: [],
  ready: ['RECEIVE'],
  receiving: [],
  received: [],
};
const allowed = (phase, event) => EVENTS[phase].includes(event);

const FILTERS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'chosen', label: 'Đã chọn' },
  { id: 'rest', label: 'Chưa chọn' },
];

function phaseOf(b, g, dirty, pending) {
  if (pending) return pending;
  if (b.status === 'Hoàn thành') return 'received';
  if (b.status !== 'Đã đặt lịch') return 'closed';
  if (b.payment.remainderStatus === 'paid') return b.fileLink ? 'ready' : 'awaiting_delivery';
  return g.selected.length > 0 && !dirty ? 'awaiting_payment' : 'selecting';
}

const dayMonth = (iso) => (iso ? vnDate(iso).slice(0, 5) : '');

function stepsOf(phase, b, g, count) {
  const of = g.limit === null ? `${count}` : `${count}/${g.limit}`;
  const paidOn = dayMonth(b.payment.remainderPaidAt);
  const after = ['awaiting_delivery', 'ready', 'receiving', 'received'].includes(phase);
  const choose =
    phase === 'selecting'
      ? { state: 'current', line: g.limit === null ? 'Chưa có số ảnh' : `Đã chọn ${of}` }
      : { state: 'done', line: after ? `Đã chốt ${of}` : `Đã lưu ${of}` };
  const pay = after
    ? { state: 'done', line: paidOn ? `Đã thanh toán ${paidOn}` : 'Đã thanh toán' }
    : phase === 'selecting'
      ? { state: 'todo', line: 'Lưu ảnh trước' }
      : phase === 'paying'
        ? { state: 'current', line: 'Đang tạo thanh toán' }
        : { state: 'current', line: g.shootDone ? 'Chờ thanh toán' : 'Chờ studio xong buổi chụp' };
  const receive =
    phase === 'received'
      ? { state: 'done', line: 'Đã nhận ảnh' }
      : phase === 'ready' || phase === 'receiving'
        ? { state: 'current', line: 'Sẵn sàng nhận ảnh' }
        : phase === 'awaiting_delivery'
          ? { state: 'wait', line: 'Studio đang chỉnh ảnh' }
          : { state: 'todo', line: 'Sau khi trả 70%' };
  return [
    { title: 'Chọn ảnh', target: 'step-choose', ...choose },
    { title: 'Thanh toán 70%', target: pay.state === 'todo' ? null : 'step-pay', ...pay },
    { title: 'Nhận ảnh', target: receive.state === 'todo' ? null : 'step-receive', ...receive },
  ];
}

// Step G9 (docs/api/09-gallery.md): choose the photos to be edited, pay the remaining 70%, then Nhận ảnh. The stepper
// shows where the customer is; below it the steps in the same order, 1 → 2 → 3: the current one open, a finished one
// folded (step 1 to the chosen photos). Moving on to the payment page is a form's submit (CLAUDE.md, NEVER 5).
export default function Gallery() {
  const { id } = useParams();
  const navigate = useNavigate();
  const booking = useApi(`/bookings/${id}`);
  const gallery = useApi(`/bookings/${id}/previews`);
  const [picked, setPicked] = useState(null); // null: what the API has saved
  const [done, setDone] = useState('');
  const [pending, setPendingState] = useState(null);
  const pendingNow = useRef(null); // read by a second press in the same tick, before the new phase is rendered
  const [ack, setAck] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [chooseOpen, setChooseOpen] = useState(false);
  const [filter, setFilter] = useState('all');
  const [pinned, setPinned] = useState(() => new Set()); // ticked since the filter changed: they stay in view
  const [viewing, setViewing] = useState(null); // the photo open in the viewer
  const swipe = useRef(null);
  const confirm = useRef(null);
  const grid = useRef(null);
  const focusNext = useRef(null);
  const save = useAction();
  const pay = useAction();
  const receive = useAction();
  const statusLine = useRef(null);
  // 1280 px and up: two columns, the photos left and the step's card right. Under 768 px: the pay button pinned.
  const wide = useMediaQuery('(min-width: 1280px)');
  const phone = useMediaQuery('(max-width: 767px)');

  function setPending(value) {
    pendingNow.current = value;
    setPendingState(value);
  }

  return (
    <CustomerLayout title={`Ảnh buổi chụp ${id}: GradStudio`}>
      <p className="back-link">
        <Link to="/lich-chup">‹ Lịch chụp của tôi</Link>
      </p>
      <h1 className="page-title">Ảnh buổi chụp {id}</h1>
      <p className="form-done" role="status">
        {done}
      </p>
      <DataState query={booking} isEmpty={() => false} loadingLabel="Đang tải booking…">
        {(b) => (
          <DataState query={gallery} isEmpty={() => false} loadingLabel="Đang tải ảnh xem trước…">
            {(g) => {
              const chosen = picked ?? g.selected;
              const dirty = picked !== null && !same(picked, g.selected);
              const phase = phaseOf(b, g, dirty, pending);
              // Step 1 is open while choosing; once saved (and after the payment) it is folded to the chosen photos,
              // and opens again on Sửa lựa chọn or Xem cả … ảnh.
              const open = phase === 'selecting' || phase === 'closed' || chooseOpen;
              const foldable = phase !== 'selecting' && phase !== 'closed';
              const paid = ['awaiting_delivery', 'ready', 'receiving', 'received'].includes(phase);
              const canToggle = allowed(phase, 'TOGGLE') && g.limit !== null && !g.locked && open;
              const tooMany = g.limit !== null && chosen.length > g.limit;
              const kept = g.limit === null ? `${g.selected.length}` : `${g.selected.length}/${g.limit}`;
              const payWhy = g.shootDone ? null : 'Studio chưa cập nhật buổi chụp hoàn thành.';
              const paying = phase === 'paying';
              const receiving = phase === 'receiving';
              const current = () => pendingNow.current ?? phase;
              // Counts per filter, and the photos in view: open, those the filter keeps (plus any ticked since it
              // changed, so a box never vanishes under the pointer); folded, the chosen ones.
              const counts = { all: g.previews.length, chosen: g.previews.filter((p) => chosen.includes(p.id)).length };
              counts.rest = counts.all - counts.chosen;
              const shown = g.previews
                .map((p, i) => ({ ...p, n: i + 1 }))
                .filter((p) =>
                  open
                    ? filter === 'all' || pinned.has(p.id) || (filter === 'chosen') === chosen.includes(p.id)
                    : chosen.includes(p.id),
                );
              // Step 1's corner button acts on step 1 only: Sửa lựa chọn / Thu gọn, or, once locked, the whole set.
              const headLabel = g.locked
                ? open
                  ? 'Chỉ xem ảnh đã chọn'
                  : `Xem cả ${g.previews.length} ảnh`
                : open
                  ? 'Thu gọn'
                  : 'Sửa lựa chọn';
              const headShort = !g.locked && !open ? 'Sửa' : null;
              const headTitle = open && !g.locked ? '1. Chọn ảnh để chỉnh sửa' : `1. Ảnh đã chọn · ${kept}`;
              // Under 768 px the pay button is pinned to the bottom of the screen while step 1 is folded; never with
              // the selection bar, which takes the same place while choosing.
              const pinPay = phone && !open;
              const at = viewing ? shown.findIndex((p) => p.id === viewing) : -1;
              const view = at >= 0 ? shown[at] : null;

              // The viewer moves within the photos in view (the filter, or the chosen ones when folded).
              function move(step) {
                const next = shown[at + step];
                if (next) setViewing(next.id);
              }

              function viewerKey(event) {
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault();
                  move(event.key === 'ArrowLeft' ? -1 : 1);
                } else if (event.key === ' ' && !event.target.closest('button, input') && view) {
                  event.preventDefault();
                  toggle(view.id);
                }
              }

              function changeFilter(next) {
                setFilter(next);
                setPinned(new Set());
              }

              function toggle(previewId) {
                if (!canToggle) return;
                setDone('');
                setPinned((prev) => new Set(prev).add(previewId));
                setPicked(chosen.includes(previewId) ? chosen.filter((x) => x !== previewId) : [...chosen, previewId]);
              }

              function saveChoice(event) {
                event.preventDefault();
                if (!allowed(current(), 'SAVE') || !dirty || tooMany || chosen.length === 0) return;
                save.run(async () => {
                  const updated = await api(`/bookings/${id}/selection`, {
                    method: 'PUT',
                    body: { previewIds: chosen },
                  });
                  gallery.setData(updated);
                  setPicked(null);
                  setChooseOpen(false);
                  focusNext.current = 'pay'; // the payment card's heading takes the focus when it appears
                  setDone(`Đã lưu ${updated.selected.length} ảnh để chỉnh sửa.`);
                });
              }

              // Opens step 1 at once, so its first box can take the focus (it is above the card the press came from).
              function openChoice() {
                flushSync(() => setChooseOpen(true));
                grid.current?.querySelector('input:not([disabled])')?.focus();
              }

              // Thanh toán 70% opens the confirmation first: the payment locks the choice, which cannot be undone.
              function openConfirm(event) {
                event.preventDefault();
                if (!allowed(current(), 'CONFIRM') || payWhy) return;
                setAck(false);
                setConfirming(true);
              }

              function payRemainder(event) {
                event.preventDefault();
                if (!ack || !allowed(current(), 'PAY')) return;
                setPending('paying');
                pay.run(async () => {
                  try {
                    const payment = await api('/payments', {
                      method: 'POST',
                      body: { bookingId: id, kind: 'remainder' },
                    });
                    navigate(`/thanh-toan/${payment.id}`);
                  } catch (err) {
                    setPending(null);
                    throw err;
                  }
                });
              }

              function receivePhotos(event) {
                event.preventDefault();
                if (!allowed(current(), 'RECEIVE')) return;
                setPending('receiving');
                receive.run(async () => {
                  try {
                    const updated = await api(`/bookings/${id}/receive`, { method: 'POST' });
                    booking.setData(updated);
                    setDone('Đã nhận ảnh. Booking đã hoàn thành.');
                    statusLine.current?.focus();
                  } finally {
                    setPending(null);
                  }
                });
              }

              // The selection bar (design: ProofingGallery's): the count, whether it is saved, how full the package
              // is, and Lưu. Under 1280 px it is stuck to the bottom of the screen inside step 1; from 1280 px it is
              // the right column's card while choosing.
              // The pay form: in the payment card, or, under 768 px while step 1 is folded, after both cards as a bar
              // that sticks to the bottom of the screen and stops at the end of the gallery (never over the footer).
              const payForm = (
                <form className={pinPay ? 'g-pay is-pinned' : 'g-pay'} noValidate onSubmit={openConfirm}>
                  {payWhy ? (
                    <span className="field-hint" id="pay-why">
                      {payWhy}
                    </span>
                  ) : (
                    <span className="field-hint g-pay-lock" id="pay-lock">
                      Sau khi thanh toán, {g.selected.length} ảnh đã chọn được khoá và không đổi được nữa.
                    </span>
                  )}
                  <Button
                    type="submit"
                    aria-disabled={payWhy || paying ? 'true' : undefined}
                    aria-describedby={payWhy ? 'pay-why' : 'pay-lock'}
                  >
                    Thanh toán {formatVND(b.pricing.remainder)}
                  </Button>
                </form>
              );

              const selbar = canToggle ? (
                <div className="g-selbar">
                  <div className="g-selbar-text">
                    <p
                      className={tooMany ? 'choice-count choice-over' : 'choice-count'}
                      id="choice-count"
                      aria-live="polite"
                    >
                      Đã chọn {chosen.length}
                      {g.limit !== null ? `/${g.limit}` : ''} ảnh
                      {tooMany ? `: bỏ bớt ${chosen.length - g.limit} ảnh` : ''}
                    </p>
                    <span className="g-save-state">
                      {dirty
                        ? 'Có thay đổi chưa lưu'
                        : g.savedAt
                          ? `Đã lưu lúc ${formatMoment(g.savedAt)}`
                          : 'Chưa lưu lựa chọn nào'}
                    </span>
                  </div>
                  {g.limit !== null ? (
                    <meter
                      className={chosen.length === g.limit ? 'g-meter is-full' : 'g-meter'}
                      min={0}
                      max={g.limit}
                      value={Math.min(chosen.length, g.limit)}
                      aria-labelledby="choice-count"
                    />
                  ) : null}
                  <div className="g-actions">
                    <Button
                      type="submit"
                      form="choice-form"
                      aria-disabled={!dirty || tooMany || chosen.length === 0 || save.busy ? 'true' : undefined}
                    >
                      {save.busy ? 'Đang lưu…' : `Lưu lựa chọn (${chosen.length} ảnh)`}
                    </Button>
                  </div>
                </div>
              ) : null;

              return (
                <>
                  <p className="conv-status-line" ref={statusLine} tabIndex={-1}>
                    {b.packageName}, ngày {vnDate(b.date)}. Trạng thái:{' '}
                    <StatusBadge tone={BOOKING_TONE[b.status]}>{b.status}</StatusBadge>
                  </p>

                  {phase === 'closed' ? (
                    <p className="step-note">
                      Booking đang ở trạng thái {b.status}: chưa chọn ảnh, thanh toán hay nhận ảnh được.
                    </p>
                  ) : (
                    <GalleryStepper
                      steps={stepsOf(phase, b, g, phase === 'selecting' ? chosen.length : g.selected.length)}
                    />
                  )}

                  <div className={open ? 'g-layout is-open' : 'g-layout'}>
                    <div className="g-main">
                      <section className="g-card gallery-step" aria-labelledby="step-choose">
                        <div className="g-card-head">
                          <h2 className="section-heading" id="step-choose">
                            {headTitle}
                          </h2>
                          {foldable && g.previews.length > 0 ? (
                            <Button
                              variant="secondary"
                              className="g-head-btn"
                              aria-expanded={open}
                              aria-controls="choice-grid"
                              aria-label={headShort ? headLabel : undefined}
                              disabled={paying}
                              onClick={() => (open ? setChooseOpen(false) : openChoice())}
                            >
                              <span className={headShort ? 'g-label-long' : undefined}>{headLabel}</span>
                              {headShort ? (
                                <span className="g-label-short" aria-hidden="true">
                                  {headShort}
                                </span>
                              ) : null}
                            </Button>
                          ) : null}
                        </div>
                        <p className="step-note">
                          {g.limit === null
                            ? 'Gói này chưa có số ảnh chỉnh, studio sẽ báo lại.'
                            : g.locked
                              ? `Đã chốt ${kept} ảnh. Studio chỉnh đúng các ảnh này.`
                              : open
                                ? `Chọn từ 1 đến ${g.limit} ảnh. Đổi được cho tới khi thanh toán 70%.`
                                : `Đã lưu ${kept} ảnh. Đổi được cho tới khi thanh toán 70%.`}
                        </p>
                        {g.previews.length === 0 ? (
                          <EmptyState>Studio chưa tải ảnh xem trước lên.</EmptyState>
                        ) : (
                          <form className="choice-form" id="choice-form" noValidate onSubmit={saveChoice}>
                            {/* The status filter (design: GalleryFilterBar, without the album tabs: a preview has no
                            album). Native radios, so ←/→ move between them; the choice stays in the page, not in
                            the URL (NEVER 4). */}
                            {open ? (
                              <fieldset className="g-filter">
                                <legend className="g-filter-label">Lọc ảnh</legend>
                                <div className="g-seg">
                                  {FILTERS.map((f) => (
                                    <label key={f.id} className="g-seg-part">
                                      <input
                                        type="radio"
                                        name="photo-filter"
                                        value={f.id}
                                        checked={filter === f.id}
                                        onChange={() => changeFilter(f.id)}
                                      />
                                      <span>
                                        {f.label} <span className="g-seg-count">· {counts[f.id]}</span>
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              </fieldset>
                            ) : null}
                            {save.error ? (
                              <p className="form-error" role="alert">
                                {save.error}
                              </p>
                            ) : null}
                            {/* Folded, the same list keeps only the chosen photos, smaller and without boxes: those stay
                            mounted (no photo loaded twice); the others are loaded when the step opens. */}
                            <ul
                              className={open ? 'preview-grid' : 'preview-grid is-folded'}
                              id="choice-grid"
                              ref={grid}
                            >
                              {shown.map((p) => (
                                <li key={p.id} className="preview-tile">
                                  <label className="preview-pick" htmlFor={`pick-${p.id}`}>
                                    <PreviewImage url={p.url} alt={`Ảnh xem trước ${p.n}`} />
                                    <span className="preview-check">
                                      <input
                                        id={`pick-${p.id}`}
                                        type="checkbox"
                                        checked={chosen.includes(p.id)}
                                        disabled={!canToggle}
                                        hidden={!open}
                                        onChange={() => toggle(p.id)}
                                      />
                                      Ảnh {p.n}
                                    </span>
                                  </label>
                                  <button
                                    type="button"
                                    className={open ? 'g-zoom' : 'g-zoom is-cover'}
                                    aria-label={`Xem lớn ảnh ${p.n}`}
                                    data-tooltip="Xem lớn"
                                    onClick={() => setViewing(p.id)}
                                  >
                                    <span className="g-zoom-mark">
                                      <Icon name="eye" />
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                            {shown.length === 0 ? (
                              <div className="g-empty">
                                <p className="step-note">
                                  {filter === 'chosen' ? 'Bạn chưa chọn ảnh nào.' : 'Bạn đã chọn hết các ảnh.'}
                                </p>
                                <Button variant="secondary" onClick={() => changeFilter('all')}>
                                  Xem tất cả ảnh
                                </Button>
                              </div>
                            ) : null}
                            {!wide ? selbar : null}
                          </form>
                        )}
                      </section>
                    </div>

                    <div className="g-side">
                      {wide ? selbar : null}
                      {phase === 'awaiting_payment' || paying ? (
                        <section className="g-card" aria-labelledby="step-pay">
                          <h2
                            className="section-heading"
                            id="step-pay"
                            tabIndex={-1}
                            ref={(el) => {
                              if (el && focusNext.current === 'pay') {
                                focusNext.current = null;
                                el.focus();
                              }
                            }}
                          >
                            2. Thanh toán 70% còn lại
                          </h2>
                          <dl className="g-summary">
                            <div>
                              <dt>Tổng gói</dt>
                              <dd>{formatVND(b.pricing.total)}</dd>
                            </div>
                            <div>
                              <dt>
                                Đã cọc 30%
                                {b.payment.depositPaidAt ? (
                                  <span className="g-summary-sub">ngày {vnDate(b.payment.depositPaidAt)}</span>
                                ) : null}
                              </dt>
                              <dd>−{formatVND(b.pricing.deposit)}</dd>
                            </div>
                            <div className="g-due">
                              <dt>Cần trả bây giờ (70%)</dt>
                              <dd>{formatVND(b.pricing.remainder)}</dd>
                            </div>
                          </dl>
                          {!pinPay ? payForm : null}
                        </section>
                      ) : null}

                      {paid ? (
                        <section className="g-card g-card-past" aria-labelledby="step-pay">
                          <h2 className="section-heading" id="step-pay">
                            2. Thanh toán 70%: đã thanh toán
                          </h2>
                          <p className="step-note">
                            {formatVND(b.pricing.remainder)}
                            {b.payment.remainderPaidAt ? ` ngày ${vnDate(b.payment.remainderPaidAt)}` : ''}. Đã thanh
                            toán đủ 100%.
                          </p>
                        </section>
                      ) : null}

                      {phase === 'awaiting_delivery' ? (
                        <section className="g-card g-card-wait" aria-labelledby="step-receive">
                          <h2 className="section-heading" id="step-receive">
                            3. Nhận ảnh: studio đang chỉnh {g.selected.length} ảnh của bạn
                          </h2>
                          <p className="step-note">
                            Bạn không cần làm gì thêm. Khi studio gửi link ảnh, nút Nhận ảnh sẽ hiện ở đây.
                          </p>
                          <ol className="g-track">
                            <li data-state="done">
                              <Icon name="check" />
                              Đã thanh toán 70%
                              {b.payment.remainderPaidAt ? ` ngày ${vnDate(b.payment.remainderPaidAt)}` : ''}
                            </li>
                            <li data-state="now" aria-current="step">
                              <Icon name="clock" />
                              Studio chỉnh {g.selected.length} ảnh bạn đã chọn
                            </li>
                            <li data-state="next">
                              <Icon name="circle" />
                              Studio gửi link ảnh
                            </li>
                            <li data-state="next">
                              <Icon name="circle" />
                              Bạn bấm Nhận ảnh, booking chuyển Hoàn thành
                            </li>
                          </ol>
                        </section>
                      ) : null}

                      {phase === 'ready' || receiving ? (
                        <section className="g-card" aria-labelledby="step-receive">
                          <h2 className="section-heading" id="step-receive">
                            3. Nhận ảnh
                          </h2>
                          <p className="step-note">
                            Studio đã gửi link {g.selected.length} ảnh đã chỉnh. Bấm Nhận ảnh để xác nhận: booking
                            chuyển Hoàn thành và link ảnh hiện ở đây.
                          </p>
                          <form className="step-form" noValidate onSubmit={receivePhotos}>
                            {receive.error ? (
                              <p className="form-error" role="alert">
                                {receive.error}
                              </p>
                            ) : null}
                            <Button
                              type="submit"
                              className={receiving ? 'is-loading' : ''}
                              aria-busy={receiving ? 'true' : undefined}
                              aria-disabled={receiving ? 'true' : undefined}
                            >
                              {receiving ? (
                                <>
                                  <span className="g-spinner" aria-hidden="true" />
                                  Đang xác nhận…
                                </>
                              ) : (
                                'Nhận ảnh'
                              )}
                            </Button>
                          </form>
                        </section>
                      ) : null}

                      {phase === 'received' ? (
                        <section className="g-card g-card-done" aria-labelledby="step-receive">
                          <h2 className="section-heading" id="step-receive">
                            3. Nhận ảnh: đã nhận
                          </h2>
                          <p className="step-note">Booking đã hoàn thành.</p>
                          {b.fileLink ? (
                            <a className="file-link" href={b.fileLink}>
                              Mở link ảnh đã chỉnh
                            </a>
                          ) : null}
                        </section>
                      ) : null}
                    </div>
                    {pinPay && (phase === 'awaiting_payment' || paying) ? payForm : null}
                  </div>

                  {/* The viewer (design: PhotoLightbox): a modal dialog, so the focus stays inside, Esc closes it and
                      the focus goes back to the Xem lớn pressed. ←/→ or a swipe change photo; Space ticks it while the
                      choice can change. No notes and no #anh-12 link (no field for a note; nothing in the URL). */}
                  {view ? (
                    <dialog
                      ref={(el) => {
                        if (el && !el.open) {
                          el.showModal();
                          // The box takes the focus, so Space ticks the photo (on Đóng it would close the viewer).
                          el.querySelector('#viewer-pick')?.focus();
                        }
                      }}
                      className="g-viewer"
                      aria-labelledby="viewer-title"
                      onClose={() => setViewing(null)}
                      onKeyDown={viewerKey}
                    >
                      <div className="g-viewer-top">
                        <h2 className="g-viewer-title" id="viewer-title">
                          Ảnh {view.n}{' '}
                          <span className="g-viewer-count">
                            · {at + 1} / {shown.length}
                          </span>
                        </h2>
                        <span className="g-viewer-name">{view.filename}</span>
                        <form method="dialog">
                          <button type="submit" className="btn g-viewer-btn">
                            <Icon name="close" />
                            Đóng
                          </button>
                        </form>
                      </div>
                      <div
                        className={chosen.includes(view.id) ? 'g-viewer-stage is-picked' : 'g-viewer-stage'}
                        // A mouse drag would start dragging the image away and the pointer would never come up here.
                        onDragStart={(event) => event.preventDefault()}
                        onPointerDown={(event) => {
                          swipe.current = event.clientX;
                        }}
                        onPointerUp={(event) => {
                          const dx = swipe.current === null ? 0 : event.clientX - swipe.current;
                          swipe.current = null;
                          if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
                        }}
                      >
                        <PreviewImage key={view.id} url={view.url} alt={`Ảnh xem trước ${view.n}`} />
                      </div>
                      <div className="g-viewer-bar">
                        <button
                          type="button"
                          className="btn g-viewer-btn g-viewer-prev"
                          aria-disabled={at === 0 ? 'true' : undefined}
                          onClick={() => move(-1)}
                        >
                          <Icon name="chevron-left" />
                          Ảnh trước
                        </button>
                        <div className="g-viewer-pick">
                          {canToggle ? (
                            <CheckField
                              id="viewer-pick"
                              label={chosen.includes(view.id) ? 'Đã chọn ảnh này' : 'Chọn ảnh này'}
                              checked={chosen.includes(view.id)}
                              onChange={() => toggle(view.id)}
                            />
                          ) : (
                            <p className="g-viewer-state">
                              {chosen.includes(view.id) ? 'Ảnh đã chọn' : 'Ảnh không chọn'}
                            </p>
                          )}
                          <p className={tooMany ? 'g-viewer-state choice-over' : 'g-viewer-state'}>
                            Đã chọn {chosen.length}
                            {g.limit !== null ? `/${g.limit}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn g-viewer-btn g-viewer-next"
                          aria-disabled={at === shown.length - 1 ? 'true' : undefined}
                          onClick={() => move(1)}
                        >
                          Ảnh sau
                          <Icon name="chevron-right" />
                        </button>
                      </div>
                      {/* The neighbours, five on each side: they also load the next photos before an arrow asks. */}
                      <ul className="g-strip">
                        {shown.slice(Math.max(0, at - 5), at + 6).map((p) => (
                          <li key={p.id}>
                            <button
                              type="button"
                              className={chosen.includes(p.id) ? 'g-strip-btn is-picked' : 'g-strip-btn'}
                              aria-current={p.id === view.id ? 'true' : undefined}
                              aria-label={`Ảnh ${p.n}${chosen.includes(p.id) ? ', đã chọn' : ''}`}
                              onClick={() => setViewing(p.id)}
                            >
                              <PreviewImage url={p.url} alt="" />
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p className="g-viewer-keys">
                        ← → đổi ảnh{canToggle ? ' · Phím cách: chọn hoặc bỏ' : ''} · Esc: đóng
                      </p>
                    </dialog>
                  ) : null}

                  {/* The step that cannot be undone: an alert dialog whose payment button stays off until the box
                      is ticked. It is in the page only while open; while the payment is being created, Esc and Xem
                      lại ảnh do nothing. */}
                  {confirming ? (
                    <dialog
                      ref={(el) => {
                        confirm.current = el;
                        if (el && !el.open) el.showModal();
                      }}
                      className="g-confirm"
                      role="alertdialog"
                      aria-labelledby="pay-confirm-title"
                      aria-describedby="pay-confirm-text"
                      onCancel={(event) => {
                        if (pendingNow.current) event.preventDefault();
                      }}
                      onClose={() => {
                        setConfirming(false);
                        // Xem lại ảnh: the photos can take the focus only once the modal dialog has closed.
                        if (focusNext.current === 'choice') {
                          focusNext.current = null;
                          openChoice();
                        }
                      }}
                    >
                      <form className="g-confirm-form" noValidate onSubmit={payRemainder}>
                        <h2 className="title" id="pay-confirm-title">
                          Thanh toán 70% và khoá {g.selected.length} ảnh đã chọn?
                        </h2>
                        <p id="pay-confirm-text">
                          Sau khi thanh toán, <strong>lựa chọn {kept} ảnh không đổi được nữa</strong>; studio chỉnh đúng
                          các ảnh này.
                        </p>
                        {g.limit !== null && g.selected.length < g.limit ? (
                          <p className="g-confirm-short">
                            Bạn mới chọn {kept} ảnh. Gói cho chọn tối đa {g.limit} ảnh; nếu muốn chọn thêm, bấm Xem lại
                            ảnh.
                          </p>
                        ) : null}
                        <CheckField
                          id="pay-ack"
                          label={`Tôi đã kiểm tra kỹ ${g.selected.length} ảnh đã chọn`}
                          checked={ack}
                          disabled={paying}
                          onChange={(event) => setAck(event.target.checked)}
                        />
                        {pay.error ? (
                          <p className="form-error" role="alert">
                            {pay.error}
                          </p>
                        ) : null}
                        <div className="g-actions">
                          <Button
                            variant="secondary"
                            disabled={paying}
                            onClick={() => {
                              focusNext.current = 'choice';
                              confirm.current?.close();
                            }}
                          >
                            Xem lại ảnh
                          </Button>
                          <Button
                            type="submit"
                            className={paying ? 'is-loading' : ''}
                            aria-busy={paying ? 'true' : undefined}
                            aria-disabled={!ack || paying ? 'true' : undefined}
                            aria-describedby={!ack ? 'pay-ack-why' : undefined}
                          >
                            {paying ? (
                              <>
                                <span className="g-spinner" aria-hidden="true" />
                                Đang xử lý…
                              </>
                            ) : (
                              `Thanh toán ${formatVND(b.pricing.remainder)}`
                            )}
                          </Button>
                        </div>
                        {!ack ? (
                          <span className="field-hint" id="pay-ack-why">
                            Đánh dấu ô xác nhận để thanh toán.
                          </span>
                        ) : null}
                      </form>
                    </dialog>
                  ) : null}
                </>
              );
            }}
          </DataState>
        )}
      </DataState>
    </CustomerLayout>
  );
}
