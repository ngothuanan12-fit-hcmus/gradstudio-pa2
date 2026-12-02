import DataState from './DataState.jsx';
import Icon from './Icon.jsx';
import StatusBadge from './StatusBadge.jsx';
import { formatMoment } from '../utils/moment.js';

const CHANNEL_LABEL = {
  inApp: 'Trong tài khoản',
  email: 'E-mail',
};

const EMAIL_STATUS = {
  sent: { tone: 'confirmed', label: 'Đã gửi' },
  pending: { tone: 'pending', label: 'Chờ gửi' },
  failed: { tone: 'conflict', label: 'Gửi lỗi' },
};

// Displays automatic reminders for the selected booking as a flat section inside the main schedule container.
export default function ReminderList({ booking, remindersQuery }) {
  const emptyExplanation =
    booking.status === 'Chờ cọc 30%'
      ? 'Chưa có nhắc lịch vì booking chưa giữ được lịch (cần cọc 30% thành công).'
      : booking.status === 'Đã hủy'
        ? 'Booking đã hủy nên không có nhắc lịch.'
        : 'Chưa có nhắc lịch nào cho booking này.';

  return (
    <section className="schedule-section reminders-section" aria-labelledby="reminders-title">
      <div className="schedule-section-head">
        <h2 className="schedule-section-title" id="reminders-title">
          Nhắc lịch buổi chụp
        </h2>
      </div>
      <DataState
        query={remindersQuery}
        isEmpty={(list) => !list.some((r) => r.bookingId === booking.id)}
        emptyText={emptyExplanation}
        loadingLabel="Đang tải nhắc lịch…"
      >
        {(list) => {
          const items = list.filter((r) => r.bookingId === booking.id);
          return (
            <ul className="reminder-list">
              {items.map((r) => {
                const statusInfo = EMAIL_STATUS[r.emailStatus] || EMAIL_STATUS.pending;
                return (
                  <li key={r.id} className="reminder-item">
                    <div className="reminder-top">
                      <p className="reminder-due">
                        <Icon name="bell" />
                        <span>
                          Nhắc lúc{' '}
                          <time className="gs-tnum" dateTime={r.dueAt}>
                            {formatMoment(r.dueAt)}
                          </time>{' '}
                          <span className="meta-line">(Trước {r.hoursBefore} giờ)</span>
                        </span>
                      </p>
                      <StatusBadge tone={statusInfo.tone}>{statusInfo.label}</StatusBadge>
                    </div>
                    <p className="reminder-msg">{r.message}</p>
                    <div className="reminder-footer">
                      <div className="reminder-channels">
                        {r.channels.map((ch) => (
                          <span key={ch} className="reminder-channel-tag">
                            {CHANNEL_LABEL[ch] || ch}
                          </span>
                        ))}
                      </div>
                      <p className="reminder-meta">
                        {r.emailStatus === 'sent' && r.emailSentAt
                          ? `Đã gửi e-mail lúc ${formatMoment(r.emailSentAt)}`
                          : r.emailStatus === 'failed'
                            ? 'Gửi e-mail không thành công'
                            : 'E-mail đang chờ đến giờ gửi'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          );
        }}
      </DataState>
    </section>
  );
}
