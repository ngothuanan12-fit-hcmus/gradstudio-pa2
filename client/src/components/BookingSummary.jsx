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

// Customer-facing summary of one booking from GET /api/bookings.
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
          Chi tiết buổi chụp
        </h2>
        <StatusBadge tone={badgeTone}>{badgeText}</StatusBadge>
      </div>

      <dl className="details-list">
        <div className="details-group">
          <div className="details-row">
            <dt>Mã booking</dt>
            <dd className="gs-tnum">{booking.id}</dd>
          </div>
          <div className="details-row">
            <dt>Loại buổi chụp</dt>
            <dd>
              {booking.sessionType}
              {booking.people > 1 ? ` · ${booking.people} người` : ''}
            </dd>
          </div>
          <div className="details-row">
            <dt>Gói chụp</dt>
            <dd>
              {booking.packageName}
              {pkgDetail ? <span className="summary-sub">{pkgDetail}</span> : null}
            </dd>
          </div>
          <div className="details-row">
            <dt>Dịch vụ thêm</dt>
            <dd>{booking.extras?.length ? booking.extras.map(formatExtra).join(', ') : 'Không có'}</dd>
          </div>
        </div>

        <div className="details-group">
          <div className="details-row">
            <dt>Ngày chụp</dt>
            <dd className="gs-tnum">
              {vnWeekday(booking.date)}, {vnDateLong(booking.date)}
            </dd>
          </div>
          <div className="details-row">
            <dt>Thời gian makeup</dt>
            <dd className="gs-tnum">
              {booking.makeup
                ? `${booking.makeup.from}–${booking.makeup.to} · ${booking.makeup.staffName}`
                : 'Không có'}
            </dd>
          </div>
          <div className="details-row">
            <dt>Chụp &amp; phòng</dt>
            <dd className="gs-tnum">
              {booking.shoot.from}–{booking.shoot.to} · {booking.shoot.staffName} · {booking.shoot.roomName}
            </dd>
          </div>
        </div>

        <div className="details-group details-group-total">
          <div className="details-row">
            <dt>Tổng giá trị gói</dt>
            <dd className="details-total-val gs-tnum">{formatVND(booking.pricing.total)}</dd>
          </div>
        </div>
      </dl>
    </section>
  );
}
