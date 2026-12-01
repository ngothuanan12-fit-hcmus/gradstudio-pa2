import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api/client.js';
import useAction from '../forms/useAction.js';
import { formatMoment, formatTime } from '../utils/moment.js';
import { formatVND } from '../utils/money.js';
import Button from './Button.jsx';
import DataState from './DataState.jsx';
import Icon from './Icon.jsx';

const PAY_STATUS_LABEL = {
  succeeded: 'Thành công',
  failed: 'Thất bại',
  pending: 'Đang chờ',
};

// Payment summary (visual priority) + transaction history accordion for the selected booking.
export default function DepositCard({ booking, paymentsQuery }) {
  const navigate = useNavigate();
  const depositAction = useAction();
  const [historyExpanded, setHistoryExpanded] = useState(null);

  const allPayments = paymentsQuery.data || [];
  const bookingPayments = allPayments.filter((p) => p.bookingId === booking.id);
  const latestFailed = bookingPayments.find((p) => p.kind === 'deposit' && p.status === 'failed');
  const pendingPay = bookingPayments.find((p) => p.status === 'pending');
  const latestDepositSuccess = bookingPayments.find((p) => p.kind === 'deposit' && p.status === 'succeeded');

  const isUnpaidPending = booking.status === 'Chờ cọc 30%' && booking.payment?.depositStatus === 'unpaid';
  const isRaceClash = booking.status === 'Chờ cọc 30%' && booking.payment?.depositStatus === 'paid';
  const isBooked = booking.status === 'Đã đặt lịch';
  const isDone = booking.status === 'Hoàn thành';
  const isCancelled = booking.status === 'Đã hủy';

  const total = booking.pricing?.total ?? 0;
  const depositAmount = booking.pricing?.deposit ?? 0;
  const remainderAmount = booking.pricing?.remainder ?? 0;
  const depositPaid = booking.payment?.depositStatus === 'paid';
  const remainderPaid = booking.payment?.remainderStatus === 'paid';
  const paidAmount = (depositPaid ? depositAmount : 0) + (remainderPaid ? remainderAmount : 0);
  const paidPercent = total > 0 ? Math.min(100, Math.round((paidAmount / total) * 100)) : 0;

  const depositStatusText = depositPaid
    ? 'Đã thanh toán'
    : pendingPay?.kind === 'deposit'
      ? 'Đang chờ cổng thanh toán'
      : latestFailed
        ? 'Thất bại gần nhất'
        : 'Chưa thanh toán';

  const remainderStatusText = remainderPaid ? 'Đã thanh toán' : 'Chưa thanh toán';
  const isHistoryAccordion = bookingPayments.length > 1;
  const isHistoryOpen = historyExpanded !== null ? historyExpanded : bookingPayments.length <= 2;

  function handleStartDeposit(event) {
    event.preventDefault();
    if (!isUnpaidPending || depositAction.busy) return;
    depositAction.run(async () => {
      const payment = await api('/payments', {
        method: 'POST',
        body: { bookingId: booking.id, kind: 'deposit' },
      });
      navigate(`/thanh-toan/${payment.id}`);
    });
  }

  return (
    <>
      <section className="schedule-section payment-summary-section" aria-labelledby="deposit-title">
        <div className="schedule-section-head">
          <h2 className="schedule-section-title" id="deposit-title">
            Tổng quan thanh toán
          </h2>
          <span className={paidPercent === 100 ? 'pay-pct-pill is-full' : 'pay-pct-pill'}>Đã trả {paidPercent}%</span>
        </div>

        <div className="pay-progress-block">
          <div className="pay-progress-meta">
            <span>Tiến độ thanh toán</span>
            <span className="gs-tnum">
              {formatVND(paidAmount)} / {formatVND(total)}
            </span>
          </div>
          <progress
            className={paidPercent === 100 ? 'pay-progress is-full' : 'pay-progress'}
            value={paidPercent}
            max={100}
            aria-label={`Đã thanh toán ${paidPercent}% tổng giá trị gói`}
          />
        </div>

        <dl className="pay-breakdown">
          <div className="pay-row">
            <dt>Tổng giá trị gói</dt>
            <dd className="gs-tnum">{formatVND(total)}</dd>
          </div>
          <div className="pay-row">
            <dt>
              Đặt cọc 30%
              <span className={depositPaid ? 'pay-inline-status is-paid' : 'pay-inline-status'}>
                {depositStatusText}
              </span>
            </dt>
            <dd className={depositPaid ? 'gs-tnum' : 'pay-amount-accent gs-tnum'}>{formatVND(depositAmount)}</dd>
          </div>
          <div className="pay-row">
            <dt>
              Còn lại 70%
              <span className={remainderPaid ? 'pay-inline-status is-paid' : 'pay-inline-status'}>
                {remainderStatusText}
              </span>
            </dt>
            <dd className={depositPaid && !remainderPaid ? 'pay-amount-accent gs-tnum' : 'gs-tnum'}>
              {formatVND(remainderAmount)}
            </dd>
          </div>
          {booking.payment?.depositPaidAt ? (
            <div className="pay-row pay-row-time">
              <dt>Thời gian cọc 30%</dt>
              <dd className="gs-tnum">{formatMoment(booking.payment.depositPaidAt)}</dd>
            </div>
          ) : null}
          {booking.payment?.remainderPaidAt ? (
            <div className="pay-row pay-row-time">
              <dt>Thời gian thanh toán 70%</dt>
              <dd className="gs-tnum">{formatMoment(booking.payment.remainderPaidAt)}</dd>
            </div>
          ) : null}
        </dl>

        {isUnpaidPending ? (
          <form className="deposit-form" noValidate onSubmit={handleStartDeposit}>
            {latestFailed ? (
              <div className="schedule-alert is-danger" role="status">
                <Icon name="alert" />
                <p>{latestFailed.message}</p>
              </div>
            ) : null}

            {pendingPay ? (
              <div className="schedule-alert is-notice">
                <Icon name="clock" />
                <div className="schedule-alert-body">
                  <p>
                    Giao dịch {pendingPay.id} đang chờ hoàn tất trên cổng thanh toán thử nghiệm
                    {pendingPay.expiresAt ? ` (hạn đến ${formatTime(pendingPay.expiresAt)})` : ''}.
                  </p>
                  <Button variant="secondary" className="pay-cta-full" to={`/thanh-toan/${pendingPay.id}`}>
                    Tiếp tục thanh toán ({pendingPay.id})
                  </Button>
                </div>
              </div>
            ) : null}

            {depositAction.error ? (
              <p className="form-error" role="alert">
                {depositAction.error}
              </p>
            ) : null}

            <Button
              variant="primary"
              type="submit"
              className="pay-cta-full"
              aria-disabled={depositAction.busy ? 'true' : undefined}
              aria-describedby="deposit-note"
            >
              {depositAction.busy
                ? 'Đang mở cổng thanh toán…'
                : latestFailed
                  ? 'Thử thanh toán lại cọc 30%'
                  : 'Thanh toán cọc 30%'}
            </Button>
            <p className="deposit-note" id="deposit-note">
              Lịch chỉ được giữ sau khi cọc 30% thành công. Phần 70% còn lại thanh toán sau buổi chụp và khi bạn chọn
              ảnh.
            </p>
          </form>
        ) : null}

        {isRaceClash ? (
          <div className="deposit-state-actions">
            <div className="schedule-alert is-danger" role="status">
              <Icon name="alert" />
              <div>
                <p>
                  <strong>Đã nhận cọc 30%, nhưng lịch chưa được giữ</strong>
                </p>
                <p>
                  {latestDepositSuccess?.message ||
                    'Đã nhận tiền cọc 30%, nhưng khung giờ đã có khách khác giữ trước. Booking vẫn ở trạng thái Chờ cọc 30%; hãy nhắn studio để đổi lịch hoặc xử lý.'}
                </p>
                {booking.payment?.depositPaidAt ? (
                  <p className="meta-line">Ghi nhận lúc {formatMoment(booking.payment.depositPaidAt)}</p>
                ) : null}
              </div>
            </div>
            <Button variant="primary" className="pay-cta-full" to="/tu-van">
              Nhắn với studio
            </Button>
          </div>
        ) : null}

        {isBooked ? (
          <div className="deposit-state-actions">
            <div className="schedule-alert is-free" role="status">
              <Icon name="check" />
              <div>
                <p>
                  Đã thanh toán cọc 30%
                  {booking.payment?.depositPaidAt ? ` lúc ${formatMoment(booking.payment.depositPaidAt)}` : ''}.
                </p>
                {remainderPaid ? (
                  <p>
                    Đã thanh toán 70% còn lại
                    {booking.payment?.remainderPaidAt ? ` lúc ${formatMoment(booking.payment.remainderPaidAt)}` : ''}.
                  </p>
                ) : (
                  <p className="meta-line">
                    Thanh toán 70% chỉ mở sau khi buổi chụp hoàn thành và bạn lưu danh sách ảnh cần chỉnh.
                  </p>
                )}
              </div>
            </div>
            <Button variant="primary" className="pay-cta-full" to={`/lich-chup/${booking.id}/anh`}>
              {remainderPaid ? 'Nhận ảnh buổi chụp' : 'Chọn ảnh & thanh toán 70%'}
            </Button>
          </div>
        ) : null}

        {isDone ? (
          <div className="deposit-state-actions">
            <div className="schedule-alert is-free" role="status">
              <Icon name="done" />
              <div>
                <p>
                  Đã thanh toán đủ 100% ({formatVND(total)}).
                  {booking.payment?.remainderPaidAt
                    ? ` Hoàn tất lúc ${formatMoment(booking.payment.remainderPaidAt)}.`
                    : ''}
                </p>
              </div>
            </div>
            {booking.fileLink ? (
              <a className="btn btn-primary pay-cta-full" href={booking.fileLink} target="_blank" rel="noreferrer">
                Mở link ảnh hoàn chỉnh
              </a>
            ) : null}
            <Button variant="secondary" className="pay-cta-full" to={`/lich-chup/${booking.id}/anh`}>
              Xem bộ ảnh buổi chụp
            </Button>
          </div>
        ) : null}

        {isCancelled ? (
          <div className="schedule-alert is-neutral" role="status">
            <Icon name="alert" />
            <div>
              <p>Booking đã hủy. Không thể thực hiện thanh toán cho booking này.</p>
              {depositPaid || remainderPaid ? (
                <p className="meta-line">
                  Đã ghi nhận {depositPaid ? `cọc 30% (${formatVND(depositAmount)})` : ''}
                  {depositPaid && remainderPaid ? ' và ' : ''}
                  {remainderPaid ? `phần còn lại 70% (${formatVND(remainderAmount)})` : ''}. Studio xử lý hoàn tiền
                  ngoài hệ thống.
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <section className="schedule-section tx-history-section" aria-labelledby="tx-history-title">
        {isHistoryAccordion ? (
          <div className="tx-history-head">
            <h3 className="deposit-history-title" id="tx-history-title">
              Lịch sử giao dịch ({bookingPayments.length})
            </h3>
            <button
              type="button"
              className="tx-accordion-btn"
              aria-expanded={isHistoryOpen}
              aria-controls={`tx-list-${booking.id}`}
              onClick={() => setHistoryExpanded(!isHistoryOpen)}
            >
              <span>{isHistoryOpen ? 'Thu gọn' : 'Xem tất cả'}</span>
              <Icon name={isHistoryOpen ? 'chevron-up' : 'chevron-down'} />
            </button>
          </div>
        ) : (
          <div className="tx-history-head">
            <h3 className="deposit-history-title" id="tx-history-title">
              Lịch sử giao dịch
            </h3>
          </div>
        )}

        <DataState
          query={paymentsQuery}
          isEmpty={(list) => !list.some((p) => p.bookingId === booking.id)}
          emptyText="Chưa có giao dịch thanh toán nào."
          loadingLabel="Đang tải lịch sử giao dịch…"
        >
          {(list) => {
            const items = list.filter((p) => p.bookingId === booking.id);
            if (isHistoryAccordion && !isHistoryOpen) {
              const latest = items[0];
              return (
                <div className="tx-collapsed-preview">
                  <span>
                    Gần nhất: {latest.kind === 'deposit' ? 'Cọc 30%' : 'Phần còn lại 70%'} ·{' '}
                    <span className="gs-tnum">{formatVND(latest.amount)}</span>
                  </span>
                  <span className={`tx-status tx-status-${latest.status}`}>
                    {PAY_STATUS_LABEL[latest.status] || latest.status}
                  </span>
                </div>
              );
            }
            return (
              <ul className="schedule-pay-list" id={`tx-list-${booking.id}`}>
                {items.map((p) => (
                  <li key={p.id} className="schedule-pay-item">
                    <div className="schedule-pay-top">
                      <strong>{p.kind === 'deposit' ? 'Cọc 30%' : 'Phần còn lại 70%'}</strong>
                      <span className="gs-tnum schedule-pay-amount">{formatVND(p.amount)}</span>
                    </div>
                    <div className="schedule-pay-meta">
                      <span className={`tx-status tx-status-${p.status}`}>
                        {PAY_STATUS_LABEL[p.status] || p.status}
                        {p.status === 'pending' && p.expiresAt ? ` · Hạn đến ${formatTime(p.expiresAt)}` : ''}
                      </span>
                      <time className="gs-tnum" dateTime={p.completedAt || p.createdAt}>
                        {formatMoment(p.completedAt || p.createdAt)}
                      </time>
                    </div>
                    {p.message ? <p className="schedule-pay-note">{p.message}</p> : null}
                  </li>
                ))}
              </ul>
            );
          }}
        </DataState>
      </section>
    </>
  );
}
