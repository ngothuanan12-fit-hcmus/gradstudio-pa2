// Checks shared by the resource routers. Each answers a field message (Vietnamese, as the contract writes it) or null;
// a route collects them into one 400 (errors.js invalid(fields)).

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A NUL byte: PostgreSQL cannot keep one in a text column, so no stored value has it. A text field carrying one is
// refused (400 on that field); an id carrying one is an id that does not exist (S1).
export const hasNul = (value) => typeof value === 'string' && value.includes('\u0000');

// The body as an object; anything else (no body, an array, a string) reads as an empty object, so every required
// field is reported missing instead of the route throwing.
export function bodyOf(req) {
  const body = req.body;
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

export function checkEmail(value) {
  if (typeof value !== 'string' || value.trim() === '') return 'Nhập e-mail.';
  if (value.length > 254 || !EMAIL.test(value) || hasNul(value)) return 'E-mail chưa đúng định dạng.';
  return null;
}

// A new account's fields (POST /api/auth/register here, POST /api/admins in 10-admin.md): one message per field.
export function accountFields({ name, email, password }) {
  const fields = {};
  if (typeof name !== 'string' || name.trim() === '' || hasNul(name)) fields.name = 'Nhập họ tên.';
  else if (name.length > 100) fields.name = 'Họ tên tối đa 100 ký tự.';
  const emailProblem = checkEmail(email);
  if (emailProblem) fields.email = emailProblem;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    fields.password = 'Mật khẩu từ 8 đến 128 ký tự.';
  }
  return fields;
}

// A date, a time and a proposed time slot (04-schedule.md, 03-conversations.md).
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function isDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const isTime = (value) => typeof value === 'string' && TIME_RE.test(value);

export function validateSlot(prefix, raw, { staffById, roomsById, fields }) {
  const slot = isPlainObject(raw) ? raw : {};
  const fromOk = isTime(slot.from);
  const toOk = isTime(slot.to);
  if (!fromOk) fields[`${prefix}.from`] = 'Giờ theo dạng HH:MM.';
  if (!toOk) fields[`${prefix}.to`] = 'Giờ theo dạng HH:MM.';
  else if (fromOk && slot.to <= slot.from) fields[`${prefix}.to`] = 'Giờ kết thúc phải sau giờ bắt đầu.';

  const staff = typeof slot.staffId === 'string' ? staffById.get(slot.staffId) : null;
  if (!staff) fields[`${prefix}.staffId`] = 'Không có nhân viên này.';

  let room = null;
  if (roomsById) {
    room = typeof slot.roomId === 'string' ? roomsById.get(slot.roomId) : null;
    if (!room) fields[`${prefix}.roomId`] = 'Không có phòng này.';
  }
  return { slot, staff, room };
}
