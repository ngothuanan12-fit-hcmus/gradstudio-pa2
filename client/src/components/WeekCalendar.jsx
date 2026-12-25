import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import { vnDateLong, vnPeriodTitle, vnShortDate, vnWeekday, weekDates } from '../utils/date.js';
import { toMinutes, toPct } from '../utils/time.js';

// Builds the compact week date picker and chronological day timeline from the booking's slots.
export default function WeekCalendar({ booking, allBookings = [], onSelectBooking }) {
  const isCancelled = booking.status === 'Đã hủy';
  const days = weekDates(booking.date);
  const monthTitle = vnPeriodTitle(booking.date, 'month');
  const stripRef = useRef(null);

  useEffect(() => {
    const strip = stripRef.current;
    const active = strip?.querySelector('.is-shoot');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return undefined;
    const target = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    strip.scrollLeft = Math.max(0, target);
    return () => {};
  }, [booking.date]);

  const events = [];
  if (booking.makeup) {
    events.push({
      id: `${booking.id}-makeup`,
      kind: 'makeup',
      icon: 'sparkles',
      kindLabel: 'Makeup',
      from: booking.makeup.from,
      to: booking.makeup.to,
      title: `Makeup với ${booking.makeup.staffName}`,
      where: `Chuẩn bị trước buổi chụp · ${booking.id}`,
    });
  }
  if (booking.shoot) {
    events.push({
      id: `${booking.id}-shoot`,
      kind: 'shoot',
      icon: 'camera',
      kindLabel: 'Chụp hình',
      from: booking.shoot.from,
      to: booking.shoot.to,
      title: `Chụp với ${booking.shoot.staffName} – ${booking.shoot.roomName}`,
      where: `Buổi chụp chính · ${booking.id}`,
    });
  }

  events.sort((a, b) => {
    const diff = toMinutes(a.from) - toMinutes(b.from);
    if (diff !== 0) return diff;
    if (a.kind === b.kind) return 0;
    return a.kind === 'makeup' ? -1 : 1;
  });

  const minFrom = events.length ? Math.min(...events.map((e) => toMinutes(e.from))) : 8 * 60;
  const maxTo = events.length ? Math.max(...events.map((e) => toMinutes(e.to))) : 18 * 60;
  const dayFrom = Math.min(8 * 60, Math.floor(minFrom / 60) * 60);
  const dayTo = Math.max(18 * 60, Math.ceil(maxTo / 60) * 60);
  const startH = Math.floor(dayFrom / 60);
  const spanH = Math.max(2, Math.ceil(dayTo / 60) - startH);
  const axisHours = [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => Math.round(startH + spanH * f));

  return (
    <>
      <section className="schedule-section week-section" aria-labelledby="week-title">
        <div className="schedule-section-head">
          <h2 className="schedule-section-title" id="week-title">
            Chọn ngày <span className="week-title-month">· {monthTitle}</span>
          </h2>
        </div>

        <ol className="week-strip" ref={stripRef}>
          {days.map((item) => {
            const isSelectedDay = item.date === booking.date;
            const otherBooking = !isSelectedDay ? allBookings.find((b) => b.date === item.date) : null;
            const hasBooking = isSelectedDay || Boolean(otherBooking);
            const cellClass = [
              'week-cell',
              hasBooking ? 'has-booking' : '',
              isSelectedDay ? (isCancelled ? 'is-shoot is-off' : 'is-shoot') : '',
              otherBooking ? 'is-other-booking' : '',
            ]
              .filter(Boolean)
              .join(' ');

            // The name of a day read out: what it shows ("T6 16"), then this. Never an aria-label in its place, which would
            // not hold the words on the screen (WCAG 2.5.3).
            let spoken = '';
            if (isSelectedDay) spoken = isCancelled ? ' buổi chụp đã hủy' : ' ngày chụp đang chọn';
            else if (otherBooking) {
              spoken = ` tháng ${Number(item.date.slice(5, 7))}, ${onSelectBooking ? 'xem lịch chụp' : 'ngày chụp'} ${otherBooking.id}`;
            }

            const inner = (
              <>
                <span className="week-dow">{item.dow}</span>
                <span className="week-num">{String(item.dayNum).padStart(2, '0')}</span>
                {otherBooking ? <span className="week-booking-indicator" aria-hidden="true" /> : null}
                {hasBooking ? <span className="sr-only">{spoken}</span> : null}
              </>
            );

            return (
              <li className={cellClass} key={item.date}>
                {otherBooking && onSelectBooking ? (
                  <button type="button" className="week-cell-btn" onClick={() => onSelectBooking(otherBooking.id)}>
                    <time dateTime={item.date}>{inner}</time>
                  </button>
                ) : (
                  <time dateTime={item.date} aria-current={isSelectedDay ? 'date' : undefined}>
                    {inner}
                  </time>
                )}
              </li>
            );
          })}
        </ol>

        <p className={isCancelled ? 'week-shoot-line is-off' : 'week-shoot-line'}>
          {isCancelled ? (
            <s>
              {vnWeekday(booking.date)}, {vnDateLong(booking.date)} · Ngày chụp {booking.id}
            </s>
          ) : (
            `${vnWeekday(booking.date)}, ${vnDateLong(booking.date)} · Ngày chụp ${booking.id}`
          )}
          {isCancelled ? ' (Đã hủy)' : ''}
        </p>
      </section>

      <section className="schedule-section timeline-section" aria-labelledby="day-schedule-title">
        <div className="schedule-section-head">
          <h2 className="schedule-section-title" id="day-schedule-title">
            Lịch trình buổi chụp
          </h2>
          <span className="schedule-date-chip gs-tnum">
            {vnWeekday(booking.date)}, {vnShortDate(booking.date)}
          </span>
        </div>

        <div className="day-bar" aria-hidden="true">
          <div className="day-axis">
            {axisHours.map((h) => (
              <span key={h} style={{ '--at': ((h * 60 - dayFrom) / (dayTo - dayFrom)) * 100 }}>
                {String(h).padStart(2, '0')}:00
              </span>
            ))}
          </div>
          <div className="day-track">
            {events.map((event) => {
              const rawAt = toPct(event.from, dayFrom, dayTo);
              const rawEnd = toPct(event.to, dayFrom, dayTo);
              const at = Math.max(0, Math.min(100, rawAt));
              const len = Math.max(2, Math.min(100 - at, rawEnd - at));
              const blockClass = [
                'day-block',
                event.kind === 'makeup' ? 'is-makeup' : 'is-shoot-slot',
                isCancelled ? 'is-off' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return <span key={event.id} className={blockClass} style={{ '--at': at, '--len': len }} />;
            })}
          </div>
        </div>

        <ol className="day-agenda">
          {events.map((event) => {
            const itemClass = [
              'day-item',
              event.kind === 'makeup' ? 'is-makeup' : 'is-shoot-slot',
              isCancelled ? 'is-off' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <li className={itemClass} key={event.id}>
                <div className="day-time-col">
                  <p className="day-time gs-tnum">
                    {isCancelled ? (
                      <s>
                        {event.from}–{event.to}
                      </s>
                    ) : (
                      `${event.from}–${event.to}`
                    )}
                  </p>
                  <span className="day-kind-tag">{event.kindLabel}</span>
                </div>
                <div className="day-body">
                  <p className="day-what">
                    <span className="day-what-icon">
                      <Icon name={isCancelled ? 'alert' : event.icon} />
                    </span>
                    <span>{isCancelled ? <s>{event.title}</s> : event.title}</span>
                  </p>
                  <p className="day-where">{isCancelled ? `Đã hủy · ${event.where}` : event.where}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
