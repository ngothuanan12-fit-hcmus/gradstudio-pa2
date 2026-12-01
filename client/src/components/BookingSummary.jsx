import StatusBadge from './StatusBadge.jsx';
import { vnDateLong, vnWeekday } from '../utils/date.js';
import { formatVND } from '../utils/money.js';
import { BOOKING_TONE } from '../utils/status.js';

function formatExtra(ex) {
  const parts = [ex.name];
  if (ex.modelName) parts.push(ex.modelName);
  if (ex.size) parts.push(`size ${ex.size}`);
  const text = parts.join(' · ');
  return ex.quantity > 1 ? `${text} × ${ex.quantity}` : text;
}

// Section 1 of Booking Bill: concise booking metadata, schedule/extras summary card, and high-contrast package total.
export default function BookingSummary({ booking }) {
  const isRaceClash = booking.status === 'Chờ cọc 30%' && booking.payment?.depositStatus === 'paid';
  const badgeTone = isRaceClash ? 'conflict' : BOOKING_TONE[booking.status] || 'neutral';
  const badgeText = isRaceClash
    ? 'Chờ cọc 30% · Trùng lịch'
    : booking.status === 'Chờ cọc 30%'
      ? 'Đã thống nhất lịch · Chờ cọc 30%'
      : booking.status;

  const durationLabel = booking.durationMinutes
    ? booking.durationMinutes % 60 === 0
      ? `${booking.durationMinutes / 60} giờ`
      : `${booking.durationMinutes} phút`
    : null;
  const pkgDetail = [durationLabel, booking.editedPhotos ? `${booking.editedPhotos} ảnh chỉnh` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="schedule-section booking-details-section" aria-labelledby="summary-title">
      <div className="schedule-section-head">
        <h2 className="schedule-section-title" id="summary-title">
          Thông tin booking
        </h2>
        <StatusBadge tone={badgeTone}>{badgeText}</StatusBadge>
      </div>

      <dl className="bill-meta-grid">
        <div className="bill-meta-item">
          <dt>Mã booking</dt>
          <dd className="gs-tnum">
            {booking.id}
            <span className="summary-sub">
              {booking.sessionType}
              {booking.people > 1 ? ` · ${booking.people} người` : ''}
            </span>
          </dd>
        </div>
        <div className="bill-meta-item">
          <dt>Gói chụp</dt>
          <dd>
            {booking.packageName}
            {pkgDetail ? <span className="summary-sub">{pkgDetail}</span> : null}
          </dd>
        </div>
      </dl>

      <div className="bill-inner-card">
        <dl className="bill-line-list">
          <div className="bill-line-row">
            <dt>
              <span className="bill-line-title">Ngày chụp</span>
            </dt>
            <dd className="gs-tnum">
              {vnWeekday(booking.date)}, {vnDateLong(booking.date)}
            </dd>
          </div>

          {booking.makeup ? (
            <div className="bill-line-row">
              <dt>
                <span className="bill-line-title">Makeup</span>
                <span className="bill-line-sub">{booking.makeup.staffName}</span>
              </dt>
              <dd className="gs-tnum">
                {booking.makeup.from}–{booking.makeup.to}
              </dd>
            </div>
          ) : null}

          <div className="bill-line-row">
            <dt>
              <span className="bill-line-title">Chụp ảnh</span>
              <span className="bill-line-sub">
                {booking.shoot.staffName} · {booking.shoot.roomName}
              </span>
            </dt>
            <dd className="gs-tnum">
              {booking.shoot.from}–{booking.shoot.to}
            </dd>
          </div>

          {booking.extras?.length ? (
            <div className="bill-line-row">
              <dt>
                <span className="bill-line-title">Dịch vụ thêm</span>
              </dt>
              <dd>{booking.extras.map(formatExtra).join(', ')}</dd>
            </div>
          ) : null}
        </dl>

        <div className="bill-inner-total">
          <span>Tổng giá trị gói</span>
          <strong className="gs-tnum">{formatVND(booking.pricing.total)}</strong>
        </div>
      </div>
    </section>
  );
}
