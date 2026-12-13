import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import Icon from '../components/Icon.jsx';
import LoadingState from '../components/LoadingState.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import useAction from '../forms/useAction.js';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { vnDateLong, vnWeekday } from '../utils/date.js';
import { formatMoment, formatTime } from '../utils/moment.js';
import { formatVND } from '../utils/money.js';
import '../styles/schedule.css';

const PAYMENT_BADGE = {
  pending: { tone: 'pending', label: 'Đang chờ thanh toán' },
  succeeded: { tone: 'confirmed', label: 'Thành công' },
  failed: { tone: 'new', label: 'Thất bại' },
};

// Steps G7 & G9 (docs/api/06-payments.md): the payment about to be made (/thanh-toan/:paymentId), with the link to the
// signed VNPay sandbox page. VNPay sends the browser back to /thanh-toan/ket-qua (PaymentReturn.jsx).
export default function PaymentGateway() {
  const { paymentId } = useParams();
  const navigate = useNavigate();
  const paymentQuery = useApi(`/payments/${paymentId}`);
  const bookingId = paymentQuery.data?.bookingId || null;
  const bookingQuery = useApi(bookingId ? `/bookings/${bookingId}` : null);
  const retryAction = useAction();

  function createReplacementPayment(event, payment) {
    event.preventDefault();
    if (retryAction.busy) return;
    retryAction.run(async () => {
      const nextPay = await api('/payments', {
        method: 'POST',
        body: { bookingId: payment.bookingId, kind: payment.kind },
      });
      navigate(`/thanh-toan/${nextPay.id}`);
    });
  }

  return (
    <CustomerLayout title="Thanh toán qua VNPay: GradStudio">
      <p className="back-link">
        <Link to="/lich-chup">‹ Lịch chụp của tôi</Link>
      </p>
      <h1 className="page-title">Thanh toán qua VNPay</h1>

      <div className="schedule-alert is-notice" role="note">
        <Icon name="clock" />
        <p>Cổng VNPay ở chế độ thử nghiệm: dùng thẻ thử, không trừ tiền thật.</p>
      </div>

      <DataState query={paymentQuery} isEmpty={(p) => !p} loadingLabel="Đang tải thông tin thanh toán…">
        {(payment) => {
          const badge = PAYMENT_BADGE[payment.status] || PAYMENT_BADGE.pending;
          const kindLabel = payment.kind === 'deposit' ? 'Cọc 30%' : 'Thanh toán 70% còn lại';

          return (
            <div className="payment-gateway-grid">
              <section className="panel" aria-labelledby="gw-pay-title">
                <div className="panel-head">
                  <h2 id="gw-pay-title">Thông tin giao dịch {payment.id}</h2>
                  <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                </div>

                <dl className="deposit-list">
                  <div className="deposit-row deposit-row-primary">
                    <dt>Số tiền thanh toán</dt>
                    <dd>{formatVND(payment.amount)}</dd>
                  </div>
                  <div className="deposit-row">
                    <dt>Mã giao dịch</dt>
                    <dd>{payment.id}</dd>
                  </div>
                  <div className="deposit-row">
                    <dt>Mã booking</dt>
                    <dd>{payment.bookingId}</dd>
                  </div>
                  <div className="deposit-row">
                    <dt>Khoản thanh toán</dt>
                    <dd>{kindLabel}</dd>
                  </div>
                  {payment.expiresAt ? (
                    <div className="deposit-row">
                      <dt>Hạn thanh toán</dt>
                      <dd className="gs-tnum">{formatMoment(payment.expiresAt)}</dd>
                    </div>
                  ) : null}
                </dl>

                {/* Only detail: failing to read the booking must not look like the payment failed. */}
                {bookingQuery.data ? (
                  <dl className="summary-list gateway-booking-meta">
                    <div className="summary-row">
                      <dt>Gói chụp</dt>
                      <dd>{bookingQuery.data.packageName}</dd>
                    </div>
                    <div className="summary-row">
                      <dt>Ngày chụp</dt>
                      <dd>
                        {vnWeekday(bookingQuery.data.date)}, {vnDateLong(bookingQuery.data.date)}
                      </dd>
                    </div>
                    <div className="summary-row">
                      <dt>Giờ chụp</dt>
                      <dd>
                        {bookingQuery.data.shoot.from}–{bookingQuery.data.shoot.to} · {bookingQuery.data.shoot.roomName}
                      </dd>
                    </div>
                  </dl>
                ) : bookingQuery.status === 'error' ? (
                  <p className="meta-line">Chưa tải được chi tiết buổi chụp.</p>
                ) : (
                  <LoadingState label="Đang tải thông tin buổi chụp…" />
                )}

                {payment.status === 'pending' && payment.paymentUrl ? (
                  <div className="gateway-action-box">
                    <p className="meta-line">
                      Bạn sẽ sang trang VNPay để trả tiền, rồi tự quay lại đây xem kết quả
                      {payment.expiresAt ? ` (hạn đến ${formatTime(payment.expiresAt)})` : ''}.
                    </p>
                    <div className="payment-actions">
                      <Button href={payment.paymentUrl}>Sang VNPay để thanh toán</Button>
                      <Button variant="secondary" to="/lich-chup">
                        Về lịch chụp của tôi
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="gateway-action-box">
                    <div className="schedule-alert is-neutral" role="status">
                      <Icon name="alert" />
                      <div>
                        <p>Giao dịch này đã kết thúc ({badge.label.toLowerCase()}), không trả tiền thêm được.</p>
                        {payment.message ? <p>{payment.message}</p> : null}
                      </div>
                    </div>
                    {retryAction.error ? (
                      <p className="form-error" role="alert">
                        {retryAction.error}
                      </p>
                    ) : null}
                    {payment.status === 'failed' ? (
                      <form
                        className="payment-actions"
                        noValidate
                        onSubmit={(event) => createReplacementPayment(event, payment)}
                      >
                        <Button variant="primary" type="submit" aria-disabled={retryAction.busy ? 'true' : undefined}>
                          {retryAction.busy ? 'Đang tạo giao dịch mới…' : 'Tạo giao dịch mới'}
                        </Button>
                        <Button variant="secondary" to={`/thanh-toan/${payment.id}/ket-qua`}>
                          Xem kết quả thanh toán
                        </Button>
                        <Button variant="secondary" to="/lich-chup">
                          Về lịch chụp của tôi
                        </Button>
                      </form>
                    ) : (
                      <div className="payment-actions">
                        <Button variant="primary" to={`/thanh-toan/${payment.id}/ket-qua`}>
                          Xem kết quả thanh toán
                        </Button>
                        <Button variant="secondary" to="/lich-chup">
                          Về lịch chụp của tôi
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          );
        }}
      </DataState>
    </CustomerLayout>
  );
}
