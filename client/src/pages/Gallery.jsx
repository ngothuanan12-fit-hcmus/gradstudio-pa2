import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import CheckField from '../components/CheckField.jsx';
import DataState from '../components/DataState.jsx';
import EmptyState from '../components/EmptyState.jsx';
import GalleryStepper from '../components/GalleryStepper.jsx';
import Icon from '../components/Icon.jsx';
import PreviewImage from '../components/PreviewImage.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import useAction from '../forms/useAction.js';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { formatVND } from '../utils/money.js';
import { vnDate } from '../utils/moment.js';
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
  const confirm = useRef(null);
  const grid = useRef(null);
  const focusNext = useRef(null);
  const save = useAction();
  const pay = useAction();
  const receive = useAction();
  const statusLine = useRef(null);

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

              function toggle(previewId) {
                if (!canToggle) return;
                setDone('');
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

                  <section className="gallery-step" aria-labelledby="step-choose">
                    <h2 className="section-heading" id="step-choose">
                      1. Chọn ảnh để chỉnh sửa
                    </h2>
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
                      <form className="choice-form" noValidate onSubmit={saveChoice}>
                        {open ? (
                          <p className={tooMany ? 'choice-count choice-over' : 'choice-count'} aria-live="polite">
                            Đã chọn {chosen.length}
                            {g.limit !== null ? `/${g.limit}` : ''} ảnh
                            {tooMany ? `: bỏ bớt ${chosen.length - g.limit} ảnh` : ''}
                            {dirty ? ' (chưa lưu)' : ''}
                          </p>
                        ) : null}
                        {save.error ? (
                          <p className="form-error" role="alert">
                            {save.error}
                          </p>
                        ) : null}
                        {/* Folded, the same list keeps only the chosen photos, smaller and without boxes: those stay
                            mounted (no photo loaded twice); the others are loaded when the step opens. */}
                        <ul className={open ? 'preview-grid' : 'preview-grid is-folded'} id="choice-grid" ref={grid}>
                          {g.previews.map((p, i) =>
                            !open && !chosen.includes(p.id) ? null : (
                              <li key={p.id}>
                                <label className="preview-pick" htmlFor={`pick-${p.id}`}>
                                  <PreviewImage url={p.url} alt={`Ảnh xem trước ${i + 1}`} />
                                  <span className="preview-check">
                                    <input
                                      id={`pick-${p.id}`}
                                      type="checkbox"
                                      checked={chosen.includes(p.id)}
                                      disabled={!canToggle}
                                      hidden={!open}
                                      onChange={() => toggle(p.id)}
                                    />
                                    Ảnh {i + 1}
                                  </span>
                                </label>
                              </li>
                            ),
                          )}
                        </ul>
                        <div className="g-actions">
                          {canToggle ? (
                            <Button
                              type="submit"
                              aria-disabled={!dirty || tooMany || chosen.length === 0 || save.busy ? 'true' : undefined}
                            >
                              {save.busy ? 'Đang lưu…' : `Lưu lựa chọn (${chosen.length} ảnh)`}
                            </Button>
                          ) : null}
                          {foldable ? (
                            <Button
                              variant="secondary"
                              aria-expanded={open}
                              aria-controls="choice-grid"
                              disabled={paying}
                              onClick={() => (open ? setChooseOpen(false) : openChoice())}
                            >
                              {g.locked
                                ? open
                                  ? 'Chỉ xem ảnh đã chọn'
                                  : `Xem cả ${g.previews.length} ảnh xem trước`
                                : open
                                  ? 'Thu gọn'
                                  : 'Sửa lựa chọn'}
                            </Button>
                          ) : null}
                        </div>
                      </form>
                    )}
                  </section>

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
                        2. Thanh toán 70% còn lại: {formatVND(b.pricing.remainder)}
                      </h2>
                      <dl className="g-summary">
                        <div>
                          <dt>Tổng gói</dt>
                          <dd>{formatVND(b.pricing.total)}</dd>
                        </div>
                        <div>
                          <dt>
                            Đã cọc 30%
                            {b.payment.depositPaidAt ? ` ngày ${vnDate(b.payment.depositPaidAt)}` : ''}
                          </dt>
                          <dd>{formatVND(b.pricing.deposit)}</dd>
                        </div>
                        <div>
                          <dt>Ảnh đã chọn</dt>
                          <dd>{kept}</dd>
                        </div>
                        <div className="g-due">
                          <dt>Cần trả bây giờ (70%)</dt>
                          <dd>{formatVND(b.pricing.remainder)}</dd>
                        </div>
                      </dl>
                      <form className="step-form" noValidate onSubmit={openConfirm}>
                        <div className="g-actions">
                          <Button
                            type="submit"
                            aria-disabled={payWhy || paying ? 'true' : undefined}
                            aria-describedby={payWhy ? 'pay-why' : undefined}
                          >
                            Thanh toán 70%
                          </Button>
                          <Button variant="secondary" disabled={paying} onClick={openChoice}>
                            Sửa lựa chọn
                          </Button>
                        </div>
                        {payWhy ? (
                          <span className="field-hint" id="pay-why">
                            {payWhy}
                          </span>
                        ) : (
                          <span className="field-hint">
                            Sau khi thanh toán, {g.selected.length} ảnh đã chọn được khoá và không đổi được nữa.
                          </span>
                        )}
                      </form>
                    </section>
                  ) : null}

                  {paid ? (
                    <section className="g-card g-card-past" aria-labelledby="step-pay">
                      <h2 className="section-heading" id="step-pay">
                        2. Thanh toán 70%: đã thanh toán
                      </h2>
                      <p className="step-note">
                        {formatVND(b.pricing.remainder)}
                        {b.payment.remainderPaidAt ? ` ngày ${vnDate(b.payment.remainderPaidAt)}` : ''}. Đã thanh toán
                        đủ 100%.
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
                        Studio đã gửi link {g.selected.length} ảnh đã chỉnh. Bấm Nhận ảnh để xác nhận: booking chuyển
                        Hoàn thành và link ảnh hiện ở đây.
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
