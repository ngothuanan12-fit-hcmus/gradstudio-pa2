import { useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import TextField from '../components/TextField.jsx';
import useApi from '../hooks/useApi.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// The 48 half-hour times of a day, 00:00 to 23:30, for a <select>: always 24-hour, whatever the system's language
// (an <input type="time"> shows 08:00 AM on an English system).
const TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
);

// Weekday and weekend opening hours (10-admin.md; product owners, part II answer 4).
const HOUR_PARTS = [
  { id: 'weekday', legend: 'Ngày thường (thứ Hai – thứ Sáu)', short: 'ngày thường' },
  { id: 'weekend', legend: 'Cuối tuần (thứ Bảy, Chủ nhật)', short: 'cuối tuần' },
];

// The form's values from the settings the API gave; field names are the API's, so a 400 lands on the same fields.
function toValues(s) {
  return {
    'openingHours.weekday.open': s.openingHours.weekday.open,
    'openingHours.weekday.close': s.openingHours.weekday.close,
    'openingHours.weekend.open': s.openingHours.weekend.open,
    'openingHours.weekend.close': s.openingHours.weekend.close,
    reminderHoursBefore: String(s.reminderHoursBefore),
  };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The checks of PUT /api/settings.
function validate(v) {
  const errors = {};
  for (const part of HOUR_PARTS) {
    const key = `openingHours.${part.id}`;
    const open = v[`${key}.open`];
    const close = v[`${key}.close`];
    if (!TIME.test(open)) errors[`${key}.open`] = 'Giờ theo dạng HH:MM.';
    if (!TIME.test(close)) errors[`${key}.close`] = 'Giờ theo dạng HH:MM.';
    else if (TIME.test(open) && close <= open) errors[`${key}.close`] = 'Giờ đóng cửa phải sau giờ mở cửa.';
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

// A time <select> labelled like TextField; a time the API holds that is not on the half hour stays in the list.
function TimeSelect({ id, label, name, value, error, onChange }) {
  const options = TIMES.includes(value) || !value ? TIMES : [...TIMES, value].sort();
  return (
    <TextField as="select" id={id} label={label} name={name} value={value} error={error} onChange={onChange}>
      {options.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </TextField>
  );
}

// Opening hours and the reminder time, saved together from one bar that exists only while something is unsaved. The
// edits live in the settings page (QuanTri.jsx), not here, so switching to the other tab and back keeps them.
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
  const [shake, setShake] = useState(false);
  const sending = useRef(false);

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

  function setValue(name, value) {
    setHoursDraft({ base, values: { ...values, [name]: value } });
    setDone('');
    setApiErrors((e) => {
      const rest = { ...e };
      delete rest[name];
      return rest;
    });
  }

  const field = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (e) => setValue(name, e.target.value),
  });

  function cancel() {
    setHoursDraft(null);
    setTried(false);
    setApiErrors({});
    setFormError(null);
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
            HOUR_PARTS.map((part) => [
              part.id,
              { open: values[`openingHours.${part.id}.open`], close: values[`openingHours.${part.id}.close`] },
            ]),
          ),
          reminderHoursBefore: Number(values.reminderHoursBefore),
        },
      });
      onSaved(saved);
      setHoursDraft(null);
      setTried(false);
      setDone(
        `Đã lưu. Mở cửa ${HOUR_PARTS.map((part) => `${part.short} ${saved.openingHours[part.id].open}–${saved.openingHours[part.id].close}`).join(', ')}; nhắc lịch trước ${saved.reminderHoursBefore} giờ.`,
      );
    } catch (error) {
      if (Object.keys(error.fields || {}).length) {
        setApiErrors(error.fields);
        form.querySelector(`[name="${Object.keys(error.fields)[0]}"]`)?.focus();
      } else {
        setFormError(error.message);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const hours = Number(values.reminderHoursBefore);
  const hoursOk = !checkErrors.reminderHoursBefore;
  const reminderError = errors.reminderHoursBefore;

  return (
    <form className="qt-form" noValidate onSubmit={save} aria-busy={busy || undefined}>
      <section className="qt-sec" aria-labelledby="hours-title">
        <div className="qt-sec-head">
          <h2 id="hours-title">Giờ mở cửa</h2>
          <p>
            Đề xuất, booking mới và đổi lịch phải nằm trong giờ mở cửa của ngày đó. Đổi giờ không đổi các booking đã có.
            Giờ theo dạng 24 giờ.
          </p>
        </div>
        <div className="qt-card">
          {HOUR_PARTS.map((part) => (
            <fieldset className="qt-fieldset" key={part.id}>
              <legend>{part.legend}</legend>
              <div className="field-row">
                <TimeSelect id={`settings-${part.id}-open`} label="Mở cửa" {...field(`openingHours.${part.id}.open`)} />
                <TimeSelect
                  id={`settings-${part.id}-close`}
                  label="Đóng cửa"
                  {...field(`openingHours.${part.id}.close`)}
                />
              </div>
            </fieldset>
          ))}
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
                maxLength={3}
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
                onChange={(e) => setValue('reminderHoursBefore', e.target.value.replace(/\D/g, '').slice(0, 3))}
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
      <p className="form-done" role="status">
        {done}
      </p>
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
  );
}

// Step G11, the Giờ mở cửa & nhắc lịch tab (/quan-tri/gio-nhac-lich). The form starts from the settings the API gave.
export default function QuanTriGio() {
  const settings = useApi('/settings');
  return (
    <DataState query={settings} isEmpty={() => false} loadingLabel="Đang tải cài đặt…">
      {(s) => <SettingsForm settings={s} onSaved={settings.setData} />}
    </DataState>
  );
}
