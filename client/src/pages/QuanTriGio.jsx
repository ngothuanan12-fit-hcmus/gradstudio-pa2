import { useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import CheckField from '../components/CheckField.jsx';
import DataState from '../components/DataState.jsx';
import Icon from '../components/Icon.jsx';
import TextField from '../components/TextField.jsx';
import TimeListbox from '../components/TimeListbox.jsx';
import DatePicker from '../components/ui/DatePicker.jsx';
import useStudioClock from '../clock/useStudioClock.js';
import useApi from '../hooks/useApi.js';
import { isValidIsoDate, vnDateLong, vnWeekday } from '../utils/date.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// The 48 half-hour times of a day, 00:00 to 23:30, for a <select>: always 24-hour, whatever the system's language
// (an <input type="time"> shows 08:00 AM on an English system).
const TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);

// The days of the week as 10-admin.md keys them, Monday first, and the copy targets of a day's hours.
const DAYS = [
  { key: 'mon', name: 'Thứ Hai' },
  { key: 'tue', name: 'Thứ Ba' },
  { key: 'wed', name: 'Thứ Tư' },
  { key: 'thu', name: 'Thứ Năm' },
  { key: 'fri', name: 'Thứ Sáu' },
  { key: 'sat', name: 'Thứ Bảy' },
  { key: 'sun', name: 'Chủ nhật' },
];
const COPY_TO = [
  { label: 'Thứ Hai – Thứ Sáu', keys: ['mon', 'tue', 'wed', 'thu', 'fri'] },
  { label: 'Thứ Bảy, Chủ nhật', keys: ['sat', 'sun'] },
  { label: 'Tất cả các ngày', keys: DAYS.map((d) => d.key) },
];
// A day switched back on starts from the sample hours of 10-admin.md.
const SAMPLE = { open: '08:00', close: '18:00' };

// The form's values from the settings the API gave. A closed day keeps the window it had in the form, so switching it
// off and on again in one edit gives the same hours back; `null` goes to the API.
function toValues(s) {
  return {
    days: Object.fromEntries(
      DAYS.map(({ key }) => {
        const w = s.openingHours[key];
        return [key, w ? { on: true, open: w.open, close: w.close } : { on: false, ...SAMPLE }];
      }),
    ),
    exceptions: s.exceptions,
    reminderHoursBefore: String(s.reminderHoursBefore),
  };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byDate = (list) => [...list].sort((x, y) => (x.date < y.date ? -1 : 1));

// The checks of PUT /api/settings for what the form holds; the names are the API's, so a 400 lands on the same fields.
function validate(v) {
  const errors = {};
  for (const { key } of DAYS) {
    const d = v.days[key];
    if (!d.on) continue;
    if (!TIME.test(d.open)) errors[`openingHours.${key}.open`] = 'Giờ theo dạng HH:MM.';
    if (!TIME.test(d.close)) errors[`openingHours.${key}.close`] = 'Giờ theo dạng HH:MM.';
    else if (TIME.test(d.open) && d.close <= d.open)
      errors[`openingHours.${key}.close`] = 'Giờ đóng cửa phải sau giờ mở cửa.';
  }
  const hours = Number(v.reminderHoursBefore);
  if (v.reminderHoursBefore === '' || !Number.isInteger(hours) || hours < 1 || hours > 168) {
    errors.reminderHoursBefore = 'Số giờ từ 1 đến 168.';
  }
  return errors;
}

// 48 → "2 ngày", 30 → "1 ngày 6 giờ", 5 → "5 giờ".
function inWords(hours) {
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return [days ? `${days} ngày` : '', rest ? `${rest} giờ` : ''].filter(Boolean).join(' ');
}

// The brief's example (07-reminders.md): GS-1024's earliest milestone is the make-up at 13:00 on 24/10/2026 (+07:00).
// The preview counts back from it, in Vietnam time whatever the browser's own zone.
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const GS_1024 = Date.UTC(2026, 9, 24, 13 - 7);
function previewAt(hours) {
  const at = new Date(GS_1024 - hours * 3600000 + 7 * 3600000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}, ${WEEKDAYS[at.getUTCDay()]} ${pad(at.getUTCDate())}/${pad(at.getUTCMonth() + 1)}/${at.getUTCFullYear()}`;
}

// The next date of a holiday suggestion (MM-DD) from today in Vietnam, this year or next.
function nextDate(monthDay, today) {
  const year = Number(today.slice(0, 4));
  const thisYear = `${year}-${monthDay}`;
  return thisYear >= today ? thisYear : `${year + 1}-${monthDay}`;
}

// A time picker (TimeListbox, after the design's ControlsPopovers); a time the API holds that is not on the half hour
// stays in its list. Called with an event-like { target: { value } }, as the other fields are.
function TimeSelect({ id, label, name, value, error, onChange, inline = false }) {
  const options = TIMES.includes(value) || !value ? TIMES : [...TIMES, value].sort();
  return (
    <TimeListbox
      id={id}
      label={label}
      name={name}
      value={value}
      options={options}
      error={error}
      inline={inline}
      onChange={(time) => onChange({ target: { value: time } })}
    />
  );
}

// Opens a <dialog> as modal when it mounts. A module-level function, so React calls it once: an inline ref callback is
// called again on every render, and after close() it would open the dialog again.
function showModalOnMount(dialog) {
  if (dialog && !dialog.open) dialog.showModal();
}

const EMPTY_EXCEPTION = { date: '', name: '', closed: true, open: '08:00', close: '12:00' };

// The add-exception dialog (after the design's date-override dialog): a date, a name, closed all day or one window.
// A native <dialog> rendered only while open; adding puts the exception in the unsaved edits, saved with Lưu.
function ExceptionDialog({ taken, onAdd, onClose }) {
  const [v, setV] = useState(EMPTY_EXCEPTION);
  const [tried, setTried] = useState(false);
  const errors = {};
  if (!isValidIsoDate(v.date)) errors.date = 'Chọn ngày.';
  else if (taken.includes(v.date)) errors.date = 'Ngày này đã có ngoại lệ.';
  if (v.name.trim() === '') errors.name = 'Nhập tên ngày.';
  else if (v.name.trim().length > 100) errors.name = 'Tên tối đa 100 ký tự.';
  if (!v.closed && v.close <= v.open) errors.close = 'Giờ đóng cửa phải sau giờ mở cửa.';
  const shown = tried ? errors : {};
  const set = (name, value) => setV((x) => ({ ...x, [name]: value }));

  function add(event) {
    event.preventDefault();
    setTried(true);
    const first = Object.keys(errors)[0];
    if (first) {
      event.currentTarget.querySelector(first === 'date' ? '#exc-date' : `[name="exc-${first}"]`)?.focus();
      return;
    }
    const name = v.name.trim();
    onAdd(
      v.closed
        ? { date: v.date, name, closed: true }
        : { date: v.date, name, closed: false, open: v.open, close: v.close },
    );
    // Closed first, then gone: onClose puts focus back on the button that opened it, once the page is not inert.
    event.currentTarget.closest('dialog').close();
  }

  return (
    <dialog className="qt-dialog" aria-labelledby="exc-title" ref={showModalOnMount} onClose={onClose}>
      <form className="qt-dialog-body" noValidate onSubmit={add}>
        <h2 id="exc-title" className="qt-dialog-title">
          Thêm ngày ngoại lệ
        </h2>
        <p className="qt-dialog-text">Ngày nghỉ hoặc giờ khác thường, thay cho giờ của thứ đó.</p>
        <DatePicker
          id="exc-date"
          label="Ngày"
          value={v.date}
          onChange={(iso) => set('date', iso)}
          error={shown.date}
          unavailableDates={taken}
          showWeekday
        />
        <TextField
          id="exc-name"
          name="exc-name"
          label="Tên"
          autoComplete="off"
          hint="Ví dụ: Tết Dương lịch."
          value={v.name}
          error={shown.name}
          onChange={(e) => set('name', e.target.value)}
        />
        <CheckField
          id="exc-closed"
          label="Nghỉ cả ngày"
          checked={v.closed}
          onChange={(e) => set('closed', e.target.checked)}
        />
        {v.closed ? null : (
          <div className="qt-row">
            <TimeSelect
              id="exc-open"
              label="Mở cửa"
              name="exc-open"
              value={v.open}
              onChange={(e) => set('open', e.target.value)}
            />
            <TimeSelect
              id="exc-close"
              label="Đóng cửa"
              name="exc-close"
              value={v.close}
              error={shown.close}
              onChange={(e) => set('close', e.target.value)}
            />
          </div>
        )}
        <div className="qt-dialog-actions">
          <Button variant="secondary" onClick={(e) => e.currentTarget.closest('dialog').close()}>
            Huỷ
          </Button>
          <Button type="submit">Thêm</Button>
        </div>
      </form>
    </dialog>
  );
}

// Opening hours, exceptions and the reminder time, saved together from one bar that exists only while something is
// unsaved. The edits live in the settings page (QuanTri.jsx), not here, so switching to the other tab and back keeps
// them.
function SettingsForm({ settings, onSaved }) {
  const { hoursDraft, setHoursDraft, nudge } = useOutletContext();
  const base = toValues(settings);
  const values = hoursDraft && same(hoursDraft.base, base) ? hoursDraft.values : base;
  const dirty = !same(values, base);
  const [tried, setTried] = useState(false);
  const [apiErrors, setApiErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [outside, setOutside] = useState([]);
  const [shake, setShake] = useState(false);
  const [adding, setAdding] = useState(false);
  const sending = useRef(false);
  const addRef = useRef(null);
  const { today } = useStudioClock();

  const checkErrors = validate(values);
  // The reminder is checked as it is typed; the times once a save has been tried (a select is never half-filled).
  const live = values.reminderHoursBefore !== '' && checkErrors.reminderHoursBefore;
  const errors = tried ? { ...apiErrors, ...checkErrors } : live ? { reminderHoursBefore: live } : {};
  const errorCount = Object.keys(checkErrors).length;

  // A sign-out tried with unsaved changes shakes the bar once.
  useEffect(() => {
    if (!nudge) return undefined;
    setShake(true);
    const timer = setTimeout(() => setShake(false), 500);
    return () => clearTimeout(timer);
  }, [nudge]);

  function change(next, touched = []) {
    setHoursDraft({ base, values: next });
    setDone('');
    setOutside([]);
    setApiErrors((e) => {
      const rest = { ...e };
      touched.forEach((name) => delete rest[name]);
      return rest;
    });
  }
  const setDay = (key, patch) =>
    change({ ...values, days: { ...values.days, [key]: { ...values.days[key], ...patch } } }, [
      `openingHours.${key}.open`,
      `openingHours.${key}.close`,
    ]);
  const copyDay = (key, keys) => {
    const days = { ...values.days };
    keys.forEach((k) => {
      days[k] = { ...values.days[key] };
    });
    change({ ...values, days });
    setDone(`Đã chép giờ của ${DAYS.find((d) => d.key === key).name}.`);
  };
  const setExceptions = (list) => change({ ...values, exceptions: byDate(list) });

  const dayField = (key, part) => ({
    name: `openingHours.${key}.${part}`,
    value: values.days[key][part],
    error: errors[`openingHours.${key}.${part}`],
    onChange: (e) => setDay(key, { [part]: e.target.value }),
  });

  function cancel() {
    setHoursDraft(null);
    setTried(false);
    setApiErrors({});
    setFormError(null);
    setOutside([]);
    setDone('Đã hoàn tác về bản đã lưu.');
  }

  async function save(event) {
    event.preventDefault();
    if (sending.current) return;
    const form = event.currentTarget;
    setTried(true);
    setFormError(null);
    const first = Object.keys(checkErrors)[0];
    if (first) {
      form.querySelector(`[name="${first}"]`)?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const saved = await api('/settings', {
        method: 'PUT',
        body: {
          openingHours: Object.fromEntries(
            DAYS.map(({ key }) => {
              const d = values.days[key];
              return [key, d.on ? { open: d.open, close: d.close } : null];
            }),
          ),
          exceptions: values.exceptions,
          reminderHoursBefore: Number(values.reminderHoursBefore),
        },
      });
      const { outsideHours, ...rest } = saved;
      onSaved(rest);
      setHoursDraft(null);
      setTried(false);
      setOutside(outsideHours || []);
      setDone(
        `Đã lưu giờ mở cửa, ${rest.exceptions.length} ngày ngoại lệ và nhắc lịch trước ${rest.reminderHoursBefore} giờ.`,
      );
    } catch (error) {
      const fields = error.fields || {};
      const onForm = Object.keys(fields).filter((name) => form.querySelector(`[name="${name}"]`));
      if (onForm.length) {
        setApiErrors(fields);
        form.querySelector(`[name="${onForm[0]}"]`)?.focus();
      } else {
        setFormError(Object.keys(fields).length ? Object.values(fields).join(' ') : error.message);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const hours = Number(values.reminderHoursBefore);
  const hoursOk = !checkErrors.reminderHoursBefore;
  const reminderError = errors.reminderHoursBefore;
  const taken = values.exceptions.map((e) => e.date);
  const suggestions = (settings.holidaySuggestions || [])
    .map((h) => ({ ...h, date: nextDate(h.monthDay, today) }))
    .filter((h) => !taken.includes(h.date));

  return (
    <>
      <form className="qt-form" noValidate onSubmit={save} aria-busy={busy || undefined}>
        <section className="qt-sec" aria-labelledby="hours-title">
          <div className="qt-sec-head">
            <h2 id="hours-title">Giờ mở cửa</h2>
            <p>
              Đề xuất, booking mới và đổi lịch phải nằm trong giờ mở cửa của ngày đó. Đổi giờ không đổi các booking đã
              có. Giờ theo dạng 24 giờ.
            </p>
          </div>
          <div className="qt-card">
            <ul className="qt-days">
              {DAYS.map(({ key, name }) => {
                const d = values.days[key];
                return (
                  <li key={key} className={d.on ? 'qt-day' : 'qt-day is-closed'}>
                    <CheckField
                      id={`day-${key}`}
                      label={name}
                      checked={d.on}
                      onChange={(e) => setDay(key, { on: e.target.checked })}
                    />
                    {d.on ? (
                      <div className="qt-slot">
                        <TimeSelect id={`settings-${key}-open`} label="Từ" inline {...dayField(key, 'open')} />
                        <TimeSelect id={`settings-${key}-close`} label="đến" inline {...dayField(key, 'close')} />
                      </div>
                    ) : (
                      <p className="qt-day-closed">Nghỉ</p>
                    )}
                    <details className="qt-copy">
                      <summary className="qt-iconbtn" aria-label={`Chép giờ ${name}`} data-tooltip="Chép giờ">
                        <Icon name="copy" />
                      </summary>
                      <div className="qt-copy-menu">
                        <p className="qt-copy-title">Chép giờ {name} sang</p>
                        {COPY_TO.map((c) => (
                          <button
                            key={c.label}
                            type="button"
                            className="qt-copy-item"
                            onClick={(e) => {
                              copyDay(key, c.keys);
                              const menu = e.currentTarget.closest('details');
                              menu.open = false;
                              menu.querySelector('summary').focus();
                            }}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
        <section className="qt-sec" aria-labelledby="exc-list-title">
          <div className="qt-sec-head">
            <h2 id="exc-list-title">Ngày ngoại lệ</h2>
            <p>
              Ngày nghỉ hoặc giờ khác thường của riêng một ngày, thay cho giờ của thứ đó. Ngày nghỉ cũng chặn đề xuất,
              booking mới và đổi lịch; booking đã có vẫn giữ nguyên.
            </p>
          </div>
          <div className="qt-card">
            <div className="qt-card-head">
              <h3 className="qt-sub">
                {values.exceptions.length} ngày <span className="qt-count">theo thứ tự ngày</span>
              </h3>
              <Button variant="secondary" ref={addRef} aria-haspopup="dialog" onClick={() => setAdding(true)}>
                Thêm ngày ngoại lệ
              </Button>
            </div>
            {values.exceptions.length ? (
              <ul className="qt-exc">
                {values.exceptions.map((e) => (
                  <li key={e.date}>
                    <span className="qt-exc-date">
                      {vnWeekday(e.date)}, {vnDateLong(e.date)}
                    </span>
                    <span className="qt-exc-name">{e.name}</span>
                    <span className="qt-exc-hours">{e.closed ? 'Nghỉ cả ngày' : `${e.open}–${e.close}`}</span>
                    <Button
                      variant="secondary"
                      aria-label={`Xoá ngày ngoại lệ ${vnDateLong(e.date)}`}
                      onClick={() => setExceptions(values.exceptions.filter((x) => x.date !== e.date))}
                    >
                      Xoá
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="qt-empty">Chưa có ngày ngoại lệ.</p>
            )}
            {suggestions.length ? (
              <div className="qt-suggest">
                <p className="qt-suggest-title">
                  Thêm nhanh ngày lễ (Bộ luật Lao động 2019, Điều 112), thành ngày nghỉ cả ngày; chỉ có hiệu lực sau khi
                  lưu:
                </p>
                <div className="qt-suggest-list">
                  {suggestions.map((h) => (
                    <Button
                      key={h.monthDay}
                      variant="secondary"
                      onClick={() =>
                        setExceptions([...values.exceptions, { date: h.date, name: h.name, closed: true }])
                      }
                    >
                      {h.name} ({vnDateLong(h.date)})
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </section>
        <section className="qt-sec" aria-labelledby="reminder-title">
          <div className="qt-sec-head">
            <h2 id="reminder-title">Nhắc lịch</h2>
            <p>Khách nhận nhắc lịch trong tài khoản và qua e-mail, trước mốc sớm nhất của buổi chụp.</p>
          </div>
          <div className="qt-card">
            <p className="field">
              <label className="field-label" htmlFor="settings-reminder">
                Gửi nhắc lịch trước buổi chụp (giờ)
              </label>
              <span className="qt-num">
                <input
                  className="input"
                  id="settings-reminder"
                  name="reminderHoursBefore"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={values.reminderHoursBefore}
                  aria-invalid={reminderError ? 'true' : undefined}
                  aria-describedby={['settings-reminder-hint', reminderError && 'settings-reminder-error']
                    .filter(Boolean)
                    .join(' ')}
                  onKeyDown={(e) => {
                    if (['e', 'E', '+', '-', '.', ','].includes(e.key)) e.preventDefault();
                  }}
                  // Typing or pasting keeps the digits only, at most three.
                  onChange={(e) =>
                    change({ ...values, reminderHoursBefore: e.target.value.replace(/\D/g, '').slice(0, 3) }, [
                      'reminderHoursBefore',
                    ])
                  }
                />
                <span className="qt-num-unit" aria-hidden="true">
                  giờ
                </span>
              </span>
              <span className="field-hint" id="settings-reminder-hint">
                {hoursOk ? `= ${inWords(hours)} trước buổi chụp. ` : ''}Từ 1 đến 168 giờ. Áp dụng cho các nhắc lịch đặt
                sau khi lưu.
              </span>
              {reminderError ? (
                <span className="field-error" id="settings-reminder-error">
                  {reminderError}
                </span>
              ) : null}
            </p>
            <p className="qt-preview">
              {hoursOk
                ? `Ví dụ: booking GS-1024 có make-up lúc 13:00, 24/10/2026, sẽ được nhắc lúc ${previewAt(hours)}.`
                : 'Nhập số giờ để xem ví dụ thời điểm nhắc.'}
            </p>
            <p className="qt-channels">Gửi trong tài khoản của khách và qua e-mail.</p>
          </div>
        </section>
        {formError ? (
          <p className="form-error" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="qt-saved" role="status">
          {done ? <p>{done}</p> : null}
          {outside.length ? (
            <div className="qt-warn">
              <p className="qt-warn-title">
                {outside.length} booking đã có nằm ngoài giờ mới. Các booking này vẫn giữ nguyên; khi đổi giờ một
                booking, giờ mới phải nằm trong giờ mở cửa.
              </p>
              <ul>
                {outside.map((o) => (
                  <li key={o.bookingId}>
                    {o.bookingId} · {vnDateLong(o.date)} {o.from}–{o.to}: {o.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {dirty ? (
          <div className={shake ? 'qt-savebar is-shake' : 'qt-savebar'}>
            <p className="qt-savebar-msg">
              <span className="qt-savebar-dot" aria-hidden="true" />
              Chưa lưu thay đổi
              {errorCount ? <span className="qt-savebar-errors"> · {errorCount} lỗi cần sửa</span> : null}
            </p>
            <div className="qt-savebar-actions">
              <Button variant="secondary" onClick={cancel} disabled={busy}>
                Huỷ
              </Button>
              <Button type="submit" aria-disabled={busy || errorCount ? 'true' : undefined}>
                {busy ? (
                  <>
                    <span className="qt-spinner" aria-hidden="true" />
                    Đang lưu…
                  </>
                ) : (
                  'Lưu'
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </form>
      {/* Outside the settings form: the dialog has a form of its own. */}
      {adding ? (
        <ExceptionDialog
          taken={taken}
          onAdd={(e) => {
            setExceptions([...values.exceptions, e]);
            setDone(`Đã thêm ngày ngoại lệ ${vnDateLong(e.date)}; bấm Lưu để áp dụng.`);
          }}
          onClose={() => {
            setAdding(false);
            addRef.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

// Step G11, the Giờ mở cửa & nhắc lịch tab (/quan-tri/gio-nhac-lich). The form starts from the settings the API gave;
// after a save the answer replaces them (the holiday suggestions, which only GET gives, stay).
export default function QuanTriGio() {
  const settings = useApi('/settings');
  return (
    <DataState query={settings} isEmpty={() => false} loadingLabel="Đang tải cài đặt…">
      {(s) => <SettingsForm settings={s} onSaved={(saved) => settings.setData((prev) => ({ ...prev, ...saved }))} />}
    </DataState>
  );
}
