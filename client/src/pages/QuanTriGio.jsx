import { useState } from 'react';
import { api } from '../api/client.js';
import Button from '../components/Button.jsx';
import DataState from '../components/DataState.jsx';
import TextField from '../components/TextField.jsx';
import useForm from '../forms/useForm.js';
import useApi from '../hooks/useApi.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Weekday and weekend opening hours (10-admin.md; product owners, part II answer 4).
const HOUR_PARTS = [
  { id: 'weekday', legend: 'ngày thường (thứ Hai – thứ Sáu)', short: 'ngày thường' },
  { id: 'weekend', legend: 'cuối tuần (thứ Bảy, Chủ nhật)', short: 'cuối tuần' },
];

// The checks of PUT /api/settings. Field names are the API's, so a 400 lands on the same fields.
function validateSettings(v) {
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

// Opening hours and the reminder time. The form starts from the settings the API gave, and every field goes every time.
function SettingsForm({ settings, onSaved }) {
  const [done, setDone] = useState('');
  const form = useForm({
    initial: {
      'openingHours.weekday.open': settings.openingHours.weekday.open,
      'openingHours.weekday.close': settings.openingHours.weekday.close,
      'openingHours.weekend.open': settings.openingHours.weekend.open,
      'openingHours.weekend.close': settings.openingHours.weekend.close,
      reminderHoursBefore: String(settings.reminderHoursBefore),
    },
    validate: validateSettings,
    onSubmit: async (v) => {
      setDone('');
      const saved = await api('/settings', {
        method: 'PUT',
        body: {
          openingHours: Object.fromEntries(
            HOUR_PARTS.map((part) => [
              part.id,
              { open: v[`openingHours.${part.id}.open`], close: v[`openingHours.${part.id}.close`] },
            ]),
          ),
          reminderHoursBefore: Number(v.reminderHoursBefore),
        },
      });
      onSaved(saved);
      setDone(
        `Đã lưu. Mở cửa ${HOUR_PARTS.map((part) => `${part.short} ${saved.openingHours[part.id].open}–${saved.openingHours[part.id].close}`).join(', ')}; nhắc lịch trước ${saved.reminderHoursBefore} giờ.`,
      );
    },
  });

  return (
    <form className="qt-form" noValidate onSubmit={form.handleSubmit}>
      <section className="qt-sec" aria-labelledby="hours-title">
        <div className="qt-sec-head">
          <h2 id="hours-title">Giờ mở cửa</h2>
          <p>
            Đề xuất, booking mới và đổi lịch phải nằm trong giờ mở cửa của ngày đó. Đổi giờ không đổi các booking đã có.
          </p>
        </div>
        <div className="qt-card">
          {HOUR_PARTS.map((part) => (
            <fieldset className="qt-fieldset" key={part.id}>
              <legend>Giờ mở cửa {part.legend}</legend>
              <div className="field-row">
                <TextField
                  id={`settings-${part.id}-open`}
                  type="time"
                  label="Mở cửa"
                  {...form.field(`openingHours.${part.id}.open`)}
                />
                <TextField
                  id={`settings-${part.id}-close`}
                  type="time"
                  label="Đóng cửa"
                  {...form.field(`openingHours.${part.id}.close`)}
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
          <TextField
            id="settings-reminder"
            type="number"
            inputMode="numeric"
            min="1"
            max="168"
            label="Gửi nhắc lịch trước buổi chụp (giờ)"
            hint="Từ 1 đến 168 giờ. Áp dụng cho các nhắc lịch đặt sau khi lưu."
            {...form.field('reminderHoursBefore')}
          />
        </div>
      </section>
      <div className="qt-actions">
        {form.formError ? (
          <p className="form-error" role="alert">
            {form.formError}
          </p>
        ) : null}
        <p className="form-done" role="status">
          {done}
        </p>
        <Button {...form.submitProps}>{form.busy ? 'Đang lưu…' : 'Lưu cài đặt'}</Button>
      </div>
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
