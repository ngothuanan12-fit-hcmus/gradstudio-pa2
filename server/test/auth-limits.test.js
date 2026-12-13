// 01-auth.md, the limits auth.test.js left half-tested: each limit on both sides, a missing or non-string field at
// sign-up, nothing stored after a refused sign-up, and staff3's role. Added after the sign-in code (caf1bc9), so a new
// file: auth.test.js keeps its first form. Messages are asserted only where the contract writes one for that case.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

const DOMAIN = '@gradstudio.test';
// An e-mail of exactly n characters, in a valid format.
const emailOf = (n, letter = 'a') => `${letter.repeat(n - DOMAIN.length)}${DOMAIN}`;
const signIn = (body) => api(server, 'POST', '/api/auth/login', { body });
const signUp = (body) => api(server, 'POST', '/api/auth/register', { body });
const userCount = async () => (await server.pool.query('SELECT count(*)::int AS n FROM users')).rows[0].n;
const fieldNames = (res) => Object.keys(res.body.error.fields ?? {}).sort();

test('Auth sign-in refuses a malformed e-mail, takes 254 characters and refuses 255', async () => {
  assert.equal((await signIn({ email: 'linh@gradstudio.test', password: 'linh-demo' })).status, 200);

  for (const email of ['linh', 'linh@', '@gradstudio.test', 'linh gradstudio.test']) {
    const res = await signIn({ email, password: 'linh-demo' });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.fields, { email: 'E-mail chưa đúng định dạng.' }, email);
  }
  // 254 characters passes the checks and is only an unknown account; 255 is a field error.
  assertError(await signIn({ email: emailOf(254), password: 'linh-demo' }), 401, 'UNAUTHENTICATED');
  const tooLong = await signIn({ email: emailOf(255), password: 'linh-demo' });
  assertError(tooLong, 400, 'VALIDATION_ERROR');
  assert.deepEqual(fieldNames(tooLong), ['email']);
});

test('Auth sign-in takes a password of 1 and of 128 characters and refuses 129', async () => {
  assert.equal((await signIn({ email: 'linh@gradstudio.test', password: 'linh-demo' })).status, 200);
  // In the limits: a wrong password, so 401, never a field error.
  assertError(await signIn({ email: 'linh@gradstudio.test', password: 'x' }), 401, 'UNAUTHENTICATED');
  assertError(await signIn({ email: 'linh@gradstudio.test', password: 'x'.repeat(128) }), 401, 'UNAUTHENTICATED');
  const over = await signIn({ email: 'linh@gradstudio.test', password: 'x'.repeat(129) });
  assertError(over, 400, 'VALIDATION_ERROR');
  assert.deepEqual(over.body.error.fields, { password: 'Mật khẩu tối đa 128 ký tự.' });
});

test('Auth sign-up refuses one past each limit and stores nothing, then takes each limit exactly', async () => {
  const before = await userCount();
  const ok = { name: 'Đỗ Quỳnh Anh', email: 'gioihan@gradstudio.test', password: 'gioihan-2026' };
  const refused = [
    [{ ...ok, name: 'a'.repeat(101) }, { name: 'Họ tên tối đa 100 ký tự.' }],
    [{ ...ok, password: 'x'.repeat(7) }, { password: 'Mật khẩu từ 8 đến 128 ký tự.' }],
    [{ ...ok, password: 'x'.repeat(129) }, { password: 'Mật khẩu từ 8 đến 128 ký tự.' }],
    [{ ...ok, email: emailOf(255) }, null],
  ];
  for (const [body, fields] of refused) {
    const res = await signUp(body);
    assertError(res, 400, 'VALIDATION_ERROR');
    if (fields) assert.deepEqual(res.body.error.fields, fields);
    else assert.deepEqual(fieldNames(res), ['email']);
  }
  assert.equal(await userCount(), before, 'a refused sign-up left an account');

  const atLimits = await signUp({ name: 'b'.repeat(100), email: emailOf(254, 'b'), password: 'x'.repeat(8) });
  assert.equal(atLimits.status, 201, atLimits.text);
  assert.equal(atLimits.body.user.name, 'b'.repeat(100));
  assert.equal(atLimits.body.user.email, emailOf(254, 'b'));
  const longest = await signUp({ name: 'C', email: 'dainhat@gradstudio.test', password: 'x'.repeat(128) });
  assert.equal(longest.status, 201, longest.text);
  assert.equal(await userCount(), before + 2);
});

test('Auth sign-up refuses a missing field or one that is not a string, and creates no account', async () => {
  const before = await userCount();
  const ok = { name: 'Phạm Bảo Ngọc', email: 'baongoc@gradstudio.test', password: 'baongoc-2026' };
  const noName = { email: ok.email, password: ok.password };
  const cases = [
    [noName, ['name']],
    [{ ...ok, name: 42 }, ['name']],
    [{ ...ok, email: ['baongoc@gradstudio.test'] }, ['email']],
    [{ ...ok, password: 12345678 }, ['password']],
    [{}, ['email', 'name', 'password']],
  ];
  for (const [body, expected] of cases) {
    const res = await signUp(body);
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(fieldNames(res), expected, JSON.stringify(body));
  }
  assert.deepEqual((await signUp(noName)).body.error.fields, { name: 'Nhập họ tên.' });
  const noBody = await api(server, 'POST', '/api/auth/register');
  assertError(noBody, 400, 'VALIDATION_ERROR');
  assert.equal(await userCount(), before, 'a refused sign-up left an account');

  assert.equal((await signUp(ok)).status, 201);
  assert.equal(await userCount(), before + 1);
});

test('Auth staff3 signs in and GET /api/auth/me answers the role staff', async () => {
  const me = await api(server, 'GET', '/api/auth/me', { token: await login(server, 'staff3') });
  assert.equal(me.status, 200, me.text);
  assert.deepEqual(me.body, {
    id: 'u-staff3',
    name: 'Hoàng Gia Huy',
    email: 'staff3@gradstudio.test',
    role: 'staff',
  });
});
