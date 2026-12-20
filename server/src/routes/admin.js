// docs/api/10-admin.md: GET and POST /api/admins, GET and PUT /api/settings, for the Superadmin only (S4). The role is
// checked before the body, and the role and id of a new Admin never come from the body.
import { Router } from 'express';
import { bookingsOutside, holidaySuggestions, readSettings, replaceSettings } from '../db/settings.js';
import { createAccount, findByEmail, listAdmins } from '../db/users.js';
import { conflict, invalid } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { accountFields, bodyOf, hasNul, isDate, isPlainObject, isTime } from '../validation.js';

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const MAX_EXCEPTIONS = 100;

const adminOut = (u) => ({ id: u.id, name: u.name, email: u.email });

// One window { open, close }, its messages under `key` (a day, or an exception that is not closed all day).
function checkWindow(raw, key, fields) {
  const w = isPlainObject(raw) ? raw : {};
  const openOk = isTime(w.open);
  if (!openOk) fields[`${key}.open`] = 'Giờ theo dạng HH:MM.';
  if (!isTime(w.close)) fields[`${key}.close`] = 'Giờ theo dạng HH:MM.';
  else if (openOk && w.close <= w.open) fields[`${key}.close`] = 'Giờ đóng cửa phải sau giờ mở cửa.';
  return { open: w.open, close: w.close };
}

// The settings of a PUT body, checked field by field as the contract's table says: { settings } or { fields }.
// Exceptions are kept by date and their names trimmed before they are counted and stored (as the mock).
function readBody(body) {
  const fields = {};
  const hours = isPlainObject(body.openingHours) ? body.openingHours : {};
  const openingHours = {};
  for (const day of WEEK) {
    openingHours[day] = hours[day] === null ? null : checkWindow(hours[day], `openingHours.${day}`, fields);
  }

  const list = Array.isArray(body.exceptions) ? body.exceptions : null;
  if (!list) fields.exceptions = 'Danh sách ngày ngoại lệ không hợp lệ.';
  else if (list.length > MAX_EXCEPTIONS) fields.exceptions = 'Tối đa 100 ngày ngoại lệ.';
  const exceptions = [];
  const seen = new Set();
  (list ?? []).slice(0, MAX_EXCEPTIONS).forEach((raw, i) => {
    const e = isPlainObject(raw) ? raw : {};
    const key = `exceptions.${i}`;
    if (!isDate(e.date)) fields[`${key}.date`] = 'Ngày theo dạng YYYY-MM-DD.';
    else if (seen.has(e.date)) fields[`${key}.date`] = 'Ngày này đã có ngoại lệ.';
    seen.add(e.date);
    const name = typeof e.name === 'string' ? e.name.trim() : '';
    if (name === '' || hasNul(name)) fields[`${key}.name`] = 'Nhập tên ngày.';
    else if (name.length > 100) fields[`${key}.name`] = 'Tên tối đa 100 ký tự.';
    if (typeof e.closed !== 'boolean') fields[`${key}.closed`] = 'Chọn nghỉ cả ngày hoặc một khung giờ.';
    if (e.closed === false) exceptions.push({ date: e.date, name, closed: false, ...checkWindow(e, key, fields) });
    else exceptions.push({ date: e.date, name, closed: true });
  });

  const h = body.reminderHoursBefore;
  if (!Number.isInteger(h) || h < 1 || h > 168) fields.reminderHoursBefore = 'Số giờ từ 1 đến 168.';

  if (Object.keys(fields).length) return { fields };
  exceptions.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { settings: { openingHours, exceptions, reminderHoursBefore: h } };
}

export default function adminRoutes({ pool }) {
  const router = Router();
  const superadmin = requireRole('superadmin');

  router.get('/admins', superadmin, async (req, res) => {
    res.json((await listAdmins(pool)).map(adminOut));
  });

  router.post('/admins', superadmin, async (req, res) => {
    const body = bodyOf(req);
    const fields = accountFields(body);
    if (Object.keys(fields).length) throw invalid(fields);
    if (await findByEmail(pool, body.email)) throw conflict('E-mail này đã có tài khoản.');
    // Always an Admin: a `role` or an `id` in the body is ignored.
    const user = await createAccount(pool, body, 'admin');
    res.status(201).json(adminOut(user));
  });

  router.get('/settings', superadmin, async (req, res) => {
    const [settings, suggestions] = await Promise.all([readSettings(pool), holidaySuggestions(pool)]);
    res.json({ ...settings, holidaySuggestions: suggestions });
  });

  router.put('/settings', superadmin, async (req, res) => {
    const { settings, fields } = readBody(bodyOf(req));
    if (fields) throw invalid(fields);
    await replaceSettings(pool, settings);
    res.json({ ...settings, outsideHours: await bookingsOutside(pool, settings) });
  });

  return router;
}
