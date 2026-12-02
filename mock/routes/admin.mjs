// docs/api/10-admin.md: Admin accounts and system settings, for the Superadmin only.
import { accountProblem, addAccount, currentUser, forbidden, invalid, ok, unauthenticated } from '../lib.mjs';
import { hoursFor, isDate, outsideHours } from './schedule.mjs';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function superadmin(req, db) {
  const user = currentUser(req, db);
  if (!user) return unauthenticated();
  if (user.role !== 'superadmin') return forbidden();
  return null;
}

const adminOut = (u) => ({ id: u.id, name: u.name, email: u.email });

function listAdmins({ req, db }) {
  return superadmin(req, db) || ok(db.users.filter((u) => u.role === 'admin').map(adminOut));
}

function createAdmin({ req, db, body }) {
  const refused = superadmin(req, db);
  if (refused) return refused;
  const problem = accountProblem(body, db);
  if (problem) return problem;
  return ok(adminOut(addAccount(db, body, 'admin')), 201);
}

const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
// Bookings that still count (not done, not cancelled): a change of hours leaves them as they are, and only says which
// ones now fall outside (product owners, part II answer 4: existing bookings stay).
const STANDING = ['Chờ cọc 30%', 'Đã đặt lịch'];

// The settings with the holiday suggestions, which only GET answers (mock/data/holidays.json).
const settingsOut = (db) => ({ ...db.settings, holidaySuggestions: db.holidays });

function readSettings({ req, db }) {
  return superadmin(req, db) || ok(settingsOut(db));
}

// One window { open, close }, its messages under `key`.
function checkWindow(w, key, fields) {
  const openOk = typeof w.open === 'string' && TIME.test(w.open);
  if (!openOk) fields[`${key}.open`] = 'Giờ theo dạng HH:MM.';
  if (typeof w.close !== 'string' || !TIME.test(w.close)) fields[`${key}.close`] = 'Giờ theo dạng HH:MM.';
  else if (openOk && w.close <= w.open) fields[`${key}.close`] = 'Giờ đóng cửa phải sau giờ mở cửa.';
  return { open: w.open, close: w.close };
}

function replaceSettings({ req, db, body }) {
  const refused = superadmin(req, db);
  if (refused) return refused;
  const b = body && typeof body === 'object' ? body : {};
  const hours = b.openingHours && typeof b.openingHours === 'object' ? b.openingHours : {};
  const fields = {};
  const week = {};
  for (const day of WEEK) {
    const w = hours[day];
    if (w === null) week[day] = null;
    else week[day] = checkWindow(w && typeof w === 'object' ? w : {}, `openingHours.${day}`, fields);
  }
  const list = Array.isArray(b.exceptions) ? b.exceptions : null;
  if (!list) fields.exceptions = 'Danh sách ngày ngoại lệ không hợp lệ.';
  else if (list.length > 100) fields.exceptions = 'Tối đa 100 ngày ngoại lệ.';
  const exceptions = [];
  const seen = new Set();
  (list || []).slice(0, 100).forEach((raw, i) => {
    const e = raw && typeof raw === 'object' ? raw : {};
    const key = `exceptions.${i}`;
    if (!isDate(e.date)) fields[`${key}.date`] = 'Ngày theo dạng YYYY-MM-DD.';
    else if (seen.has(e.date)) fields[`${key}.date`] = 'Ngày này đã có ngoại lệ.';
    seen.add(e.date);
    const name = typeof e.name === 'string' ? e.name.trim() : '';
    if (name === '') fields[`${key}.name`] = 'Nhập tên ngày.';
    else if (name.length > 100) fields[`${key}.name`] = 'Tên tối đa 100 ký tự.';
    if (typeof e.closed !== 'boolean') fields[`${key}.closed`] = 'Chọn nghỉ cả ngày hoặc một khung giờ.';
    if (e.closed === false) exceptions.push({ date: e.date, name, closed: false, ...checkWindow(e, key, fields) });
    else exceptions.push({ date: e.date, name, closed: true });
  });
  const h = b.reminderHoursBefore;
  if (!Number.isInteger(h) || h < 1 || h > 168) fields.reminderHoursBefore = 'Số giờ từ 1 đến 168.';
  if (Object.keys(fields).length) return invalid(fields);
  exceptions.sort((x, y) => (x.date < y.date ? -1 : 1));
  db.settings = { openingHours: week, exceptions, reminderHoursBefore: h };
  // The bookings that still count and now fall outside the hours, by date: a warning only, nothing changes.
  const outside = db.bookings
    .filter((bk) => STANDING.includes(bk.status))
    .map((bk) => {
      const slots = [bk.makeup, bk.shoot].filter(Boolean);
      const at = hoursFor(db, bk.date);
      if (!outsideHours(at, slots)) return null;
      return {
        bookingId: bk.id,
        date: bk.date,
        from: slots[0].from,
        to: slots[slots.length - 1].to,
        reason: `${at.reason}.`,
      };
    })
    .filter(Boolean)
    .sort((x, y) => (x.date === y.date ? (x.bookingId < y.bookingId ? -1 : 1) : x.date < y.date ? -1 : 1));
  return ok({ ...db.settings, outsideHours: outside });
}

export default [
  { method: 'GET', path: '/api/admins', handler: listAdmins },
  { method: 'POST', path: '/api/admins', handler: createAdmin },
  { method: 'GET', path: '/api/settings', handler: readSettings },
  { method: 'PUT', path: '/api/settings', handler: replaceSettings },
];
