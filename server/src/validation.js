// Checks shared by the resource routers. Each answers a field message (Vietnamese, as the contract writes it) or null;
// a route collects them into one 400 (errors.js invalid(fields)).

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The body as an object; anything else (no body, an array, a string) reads as an empty object, so every required
// field is reported missing instead of the route throwing.
export function bodyOf(req) {
  const body = req.body;
  return body && typeof body === 'object' && !Array.isArray(body) ? body : {};
}

export function checkEmail(value) {
  if (typeof value !== 'string' || value.trim() === '') return 'Nhập e-mail.';
  if (value.length > 254 || !EMAIL.test(value)) return 'E-mail chưa đúng định dạng.';
  return null;
}

// A new account's fields (POST /api/auth/register here, POST /api/admins in 10-admin.md): one message per field.
export function accountFields({ name, email, password }) {
  const fields = {};
  if (typeof name !== 'string' || name.trim() === '') fields.name = 'Nhập họ tên.';
  else if (name.length > 100) fields.name = 'Họ tên tối đa 100 ký tự.';
  const emailProblem = checkEmail(email);
  if (emailProblem) fields.email = emailProblem;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    fields.password = 'Mật khẩu từ 8 đến 128 ký tự.';
  }
  return fields;
}
