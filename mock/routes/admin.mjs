// docs/api/10-admin.md: Admin accounts and system settings, for the Superadmin only.
import { accountProblem, addAccount, currentUser, forbidden, invalid, ok, unauthenticated } from '../lib.mjs';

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

function readSettings({ req, db }) {
  return superadmin(req, db) || ok(db.settings);
}

function replaceSettings({ req, db, body }) {
  const refused = superadmin(req, db);
  if (refused) return refused;
  const b = body && typeof body === 'object' ? body : {};
  const hours = b.openingHours && typeof b.openingHours === 'object' ? b.openingHours : {};
  const fields = {};
  const saved = {};
  for (const part of ['weekday', 'weekend']) {
    const day = hours[part] && typeof hours[part] === 'object' ? hours[part] : {};
    const key = `openingHours.${part}`;
    const openOk = typeof day.open === 'string' && TIME.test(day.open);
    if (!openOk) fields[`${key}.open`] = 'Giờ theo dạng HH:MM.';
    if (typeof day.close !== 'string' || !TIME.test(day.close)) fields[`${key}.close`] = 'Giờ theo dạng HH:MM.';
    else if (openOk && day.close <= day.open) fields[`${key}.close`] = 'Giờ đóng cửa phải sau giờ mở cửa.';
    saved[part] = { open: day.open, close: day.close };
  }
  const h = b.reminderHoursBefore;
  if (!Number.isInteger(h) || h < 1 || h > 168) fields.reminderHoursBefore = 'Số giờ từ 1 đến 168.';
  if (Object.keys(fields).length) return invalid(fields);
  db.settings = { openingHours: saved, reminderHoursBefore: h };
  return ok(db.settings);
}

export default [
  { method: 'GET', path: '/api/admins', handler: listAdmins },
  { method: 'POST', path: '/api/admins', handler: createAdmin },
  { method: 'GET', path: '/api/settings', handler: readSettings },
  { method: 'PUT', path: '/api/settings', handler: replaceSettings },
];
