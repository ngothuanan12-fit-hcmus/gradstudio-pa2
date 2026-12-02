import { useRef, useState } from 'react';
import { Link } from 'react-router';
import BillSheet from '../components/BillSheet.jsx';
import BookingSummary from '../components/BookingSummary.jsx';
import DataState from '../components/DataState.jsx';
import DepositCard from '../components/DepositCard.jsx';
import Icon from '../components/Icon.jsx';
import ReminderList from '../components/ReminderList.jsx';
import useMediaQuery from '../components/useMediaQuery.js';
import WeekCalendar from '../components/WeekCalendar.jsx';
import useApi from '../hooks/useApi.js';
import CustomerLayout from '../layouts/CustomerLayout.jsx';
import { vnDateLong } from '../utils/date.js';
import '../styles/schedule.css';

// Step G7 (docs/api/05-bookings.md, 06-payments.md, 07-reminders.md): customer's bookings, calendar, reminders, and deposit flow.
export default function LichChup() {
  const bookingsQuery = useApi('/bookings');
  const remindersQuery = useApi('/reminders');
  const paymentsQuery = useApi('/payments');
  const [selectedId, setSelectedId] = useState(null);
  const [billOpen, setBillOpen] = useState(false);
  const isCompact = useMediaQuery('(max-width: 1279px)');
  const billTriggerRef = useRef(null);

  const hasBookings =
    bookingsQuery.status === 'ready' && Array.isArray(bookingsQuery.data) && bookingsQuery.data.length > 0;

  return (
    <CustomerLayout title="Lịch chụp của tôi: GradStudio">
      {!hasBookings ? (
        <div className="schedule-state-shell">
          <h1 className="page-title">Lịch chụp của tôi</h1>
          <DataState
            query={bookingsQuery}
            emptyText={
              <>
                Bạn chưa có buổi chụp nào. Hãy mở <Link to="/tu-van">Hội thoại với studio</Link> để tư vấn và đặt lịch.
              </>
            }
            loadingLabel="Đang tải lịch chụp…"
          >
            {() => null}
          </DataState>
        </div>
      ) : (
        <DataState
          query={bookingsQuery}
          emptyText={
            <>
              Bạn chưa có buổi chụp nào. Hãy mở <Link to="/tu-van">Hội thoại với studio</Link> để tư vấn và đặt lịch.
            </>
          }
          loadingLabel="Đang tải lịch chụp…"
        >
          {(list) => {
            const booking = list.find((b) => b.id === selectedId) || list[0];
            return (
              <>
                <div className="schedule-layout">
                  {/* .schedule-main sits first in DOM and left at >=1280px so Tab order matches visual order. */}
                  <div className="schedule-main">
                    <div className="schedule-container">
                      <section
                        className="schedule-section schedule-selector-section"
                        aria-labelledby="schedule-page-title"
                      >
                        <div className="schedule-selector-header">
                          <div className="schedule-section-head schedule-top-head">
                            <h1 className="schedule-page-title" id="schedule-page-title">
                              Lịch chụp của tôi
                            </h1>

                            {isCompact ? (
                              <button
                                ref={billTriggerRef}
                                type="button"
                                className="bill-trigger-btn"
                                aria-haspopup="dialog"
                                aria-expanded={billOpen}
                                aria-controls={billOpen ? 'bill-sheet' : undefined}
                                aria-label="Xem hóa đơn và thanh toán"
                                onClick={() => setBillOpen(true)}
                              >
                                <Icon name="receipt" />
                                <span className="panel-tooltip" aria-hidden="true">
                                  Hóa đơn
                                </span>
                              </button>
                            ) : null}
                          </div>

                          {list.length > 1 ? (
                            <p className="schedule-subtitle">
                              Bạn có {list.length} lịch chụp. Chọn một mã để xem lịch trình và thanh toán.
                            </p>
                          ) : null}
                        </div>

                        <div className="booking-switcher" role="group" aria-label="Chọn buổi chụp của bạn">
                          {list.map((item) => {
                            const active = item.id === booking.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                className="booking-switch-btn"
                                aria-pressed={active}
                                onClick={() => setSelectedId(item.id)}
                              >
                                <span className="booking-switch-id">{item.id}</span>
                                <span className="booking-switch-meta gs-tnum">
                                  {vnDateLong(item.date)} · {item.shoot.from}–{item.shoot.to}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      <WeekCalendar booking={booking} allBookings={list} onSelectBooking={setSelectedId} />
                      <ReminderList booking={booking} remindersQuery={remindersQuery} />
                    </div>
                  </div>

                  {!isCompact ? (
                    <aside className="schedule-side" aria-label="Chi tiết booking và thanh toán">
                      <div className="schedule-container schedule-side-container">
                        <BookingSummary booking={booking} />
                        <DepositCard key={booking.id} booking={booking} paymentsQuery={paymentsQuery} />
                      </div>
                    </aside>
                  ) : null}
                </div>

                {isCompact ? (
                  <BillSheet
                    open={billOpen}
                    onClose={() => setBillOpen(false)}
                    triggerRef={billTriggerRef}
                    booking={booking}
                    paymentsQuery={paymentsQuery}
                  />
                ) : null}
              </>
            );
          }}
        </DataState>
      )}
    </CustomerLayout>
  );
}
