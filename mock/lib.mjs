// Helpers shared by the mock's route modules. Node built-in modules only.

// An answer: the status and the JSON body. Route handlers return one of these.
export function ok(body, status = 200) {
  return { status, body };
}

// An error in the one shape of docs/api/README.md.
export function fail(status, code, message, extra = {}) {
  return { status, body: { error: { code, message, ...extra } } };
}

export const unauthenticated = () => fail(401, 'UNAUTHENTICATED', 'Bạn cần đăng nhập.');
export const forbidden = () => fail(403, 'FORBIDDEN', 'Bạn không có quyền làm việc này.');
export const notFound = () => fail(404, 'NOT_FOUND', 'Không tìm thấy.');

// A 400 with one message per field; `fields` is an object, e.g. { email: 'Nhập e-mail.' }.
export function invalid(fields, message = 'Thông tin chưa hợp lệ.') {
  return fail(400, 'VALIDATION_ERROR', message, { fields });
}

// The mock's token is `token-<user id>`, so it still works after the mock restarts (PA#3 rubric).
export function tokenFor(user) {
  return `token-${user.id}`;
}

// The signed-in user from `Authorization: Bearer <token>`, or null.
export function currentUser(req, db) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer (token-[\w-]+)$/);
  if (!match) return null;
  return db.users.find((u) => tokenFor(u) === match[1] && u.password) || null;
}

// The user object of docs/api/01-auth.md: never the password.
export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The checks of a new account (POST /api/admins in 10-admin.md, POST /api/auth/register in 01-auth.md): one message per
// field, or a 409 when the e-mail (compared without case) already has an account; null when the body is fine.
export function accountProblem(body, db) {
  const { name, email, password } = body && typeof body === 'object' ? body : {};
  const fields = {};
  if (typeof name !== 'string' || name.trim() === '') fields.name = 'Nhập họ tên.';
  else if (name.length > 100) fields.name = 'Họ tên tối đa 100 ký tự.';
  if (typeof email !== 'string' || email.trim() === '') fields.email = 'Nhập e-mail.';
  else if (email.length > 254 || !EMAIL.test(email)) fields.email = 'E-mail chưa đúng định dạng.';
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    fields.password = 'Mật khẩu từ 8 đến 128 ký tự.';
  }
  if (Object.keys(fields).length) return invalid(fields);
  if (db.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
    return fail(409, 'CONFLICT', 'E-mail này đã có tài khoản.');
  }
  return null;
}

// Adds an account with the given role, its id `u-<part of the e-mail before @>` (with -2, -3… if taken). Kept in memory
// only: the mock forgets it when it restarts. The mock keeps passwords as plain text (mock/data/README.md).
export function addAccount(db, { name, email, password }, role) {
  const short = email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-');
  let id = `u-${short}`;
  for (let n = 2; db.users.some((u) => u.id === id); n++) id = `u-${short}-${n}`;
  const user = { id, name: name.trim(), email, password, role };
  db.users.push(user);
  return user;
}
