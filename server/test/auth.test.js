// 01-auth.md on the server (PA#4 rubric, criterion 5: sign-in, JWT and roles; S1 for the sign-in fields).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { seed } from '../src/db/seed.js';
import { DEMO, api, assertError, login, startServer } from './helpers.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

const b64url = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
const parts = (token) => token.split('.').map((p, i) => (i < 2 ? JSON.parse(Buffer.from(p, 'base64url')) : p));

// A JWT made here, to send tokens the server must refuse: another secret, alg none, expired, edited.
function makeJwt(payload, secret, header = { alg: 'HS256', typ: 'JWT' }) {
  const head = `${b64url(header)}.${b64url(payload)}`;
  if (header.alg === 'none') return `${head}.`;
  return `${head}.${crypto.createHmac('sha256', secret).update(head).digest('base64url')}`;
}

test('Auth sign-in answers a JWT signed with JWT_SECRET (HS256) that expires within 24 hours', async () => {
  const res = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'linh@gradstudio.test', password: 'linh-demo' },
  });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(res.body.user, {
    id: 'u-linh',
    name: 'Nguyễn Thùy Linh',
    email: 'linh@gradstudio.test',
    role: 'customer',
  });
  const [header, payload, signature] = parts(res.body.token);
  assert.equal(header.alg, 'HS256');
  const [head, body] = res.body.token.split('.');
  const expected = crypto.createHmac('sha256', server.config.jwtSecret).update(`${head}.${body}`).digest('base64url');
  assert.equal(signature, expected, 'not signed with JWT_SECRET');
  assert.equal(typeof payload.exp, 'number');
  assert.ok(payload.exp > Date.now() / 1000, 'already expired');
  assert.ok(payload.exp - Date.now() / 1000 <= 24 * 3600 + 5, `exp more than 24 hours ahead: ${payload.exp}`);
  assert.ok(!JSON.stringify(payload).includes('linh-demo'), 'the password is in the token');
});

test('Auth a wrong password and an unknown e-mail get the same answer', async () => {
  const wrongPassword = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'linh@gradstudio.test', password: 'sai-mat-khau' },
  });
  const unknownEmail = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'khong-co-ai@gradstudio.test', password: 'sai-mat-khau' },
  });
  assertError(wrongPassword, 401, 'UNAUTHENTICATED');
  assert.equal(unknownEmail.status, wrongPassword.status);
  assert.deepEqual(unknownEmail.body, wrongPassword.body);
  // A customer seen only in old conversations has no password: the same answer again.
  const noPassword = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'uyen@gradstudio.test', password: 'uyen-demo' },
  });
  assert.deepEqual(noPassword.body, wrongPassword.body);
});

test('Auth every demo account signs in and GET /api/auth/me answers its own user and role', async () => {
  const roles = { linh: 'customer', customer2: 'customer', thao: 'admin', mai: 'staff', tuan: 'staff' };
  for (const name of DEMO) {
    const token = await login(server, name);
    const me = await api(server, 'GET', '/api/auth/me', { token });
    assert.equal(me.status, 200, `${name}: ${me.text}`);
    assert.equal(me.body.email, `${name}@gradstudio.test`);
    assert.deepEqual(Object.keys(me.body).sort(), ['email', 'id', 'name', 'role']);
    if (roles[name]) assert.equal(me.body.role, roles[name]);
  }
  const superadmin = await api(server, 'GET', '/api/auth/me', { token: await login(server, 'superadmin') });
  assert.equal(superadmin.body.role, 'superadmin');
  // The e-mail is compared without case at sign-in.
  const upper = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'THAO@GradStudio.test', password: 'thao-demo' },
  });
  assert.equal(upper.status, 200, upper.text);
  assert.equal(upper.body.user.id, 'u-thao');
});

test('Auth a protected endpoint answers 401 to no token, another secret, alg none, an expired or edited token', async () => {
  const good = await login(server, 'customer2');
  assert.equal((await api(server, 'GET', '/api/auth/me', { token: good })).status, 200);

  const now = Math.floor(Date.now() / 1000);
  const claims = { ...parts(good)[1] };
  const edited = (() => {
    const [h, , s] = good.split('.');
    return `${h}.${b64url({ ...claims, role: 'admin', sub: 'u-thao' })}.${s}`;
  })();
  const refused = {
    'no token': undefined,
    'another secret': makeJwt({ ...claims, exp: now + 3600 }, 'wrong-secret'),
    'alg none': makeJwt({ ...claims, exp: now + 3600 }, null, { alg: 'none', typ: 'JWT' }),
    expired: makeJwt({ ...claims, iat: now - 7200, exp: now - 3600 }, server.config.jwtSecret),
    'edited payload': edited,
    'not a JWT': 'abc.def',
  };
  for (const [what, token] of Object.entries(refused)) {
    const res = await api(server, 'GET', '/api/auth/me', { token });
    assertError(res, 401, 'UNAUTHENTICATED');
    assert.ok(res.body, what);
  }
  const wrongScheme = await api(server, 'GET', '/api/auth/me', { headers: { authorization: `Token ${good}` } });
  assertError(wrongScheme, 401, 'UNAUTHENTICATED');
});

test('Auth sign-up creates a customer, ignores a role in the body, stores the password hashed and signs in', async () => {
  const res = await api(server, 'POST', '/api/auth/register', {
    body: { name: 'Đỗ Quỳnh Anh', email: 'quynhanh@gradstudio.test', password: 'quynhanh-2026', role: 'admin' },
  });
  assert.equal(res.status, 201, res.text);
  assert.deepEqual(res.body.user, {
    id: 'u-quynhanh',
    name: 'Đỗ Quỳnh Anh',
    email: 'quynhanh@gradstudio.test',
    role: 'customer',
  });
  const me = await api(server, 'GET', '/api/auth/me', { token: res.body.token });
  assert.equal(me.body.role, 'customer');
  const { rows } = await server.pool.query('SELECT role, password_hash FROM users WHERE id = $1', ['u-quynhanh']);
  assert.equal(rows[0].role, 'customer');
  assert.ok(!rows[0].password_hash.includes('quynhanh-2026'), 'password stored as text');
  const again = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'quynhanh@gradstudio.test', password: 'quynhanh-2026' },
  });
  assert.equal(again.status, 200, again.text);
});

test('Auth sign-up refuses an e-mail that has an account, in any case', async () => {
  const res = await api(server, 'POST', '/api/auth/register', {
    body: { name: 'Nguyễn Thùy Linh', email: 'LINH@gradstudio.test', password: 'linh-demo-2026' },
  });
  assertError(res, 409, 'CONFLICT');
  const { rows } = await server.pool.query('SELECT count(*)::int AS n FROM users WHERE lower(email) = $1', [
    'linh@gradstudio.test',
  ]);
  assert.equal(rows[0].n, 1);
});

test('Auth a bad body gets 400 with one message per field', async () => {
  const empty = await api(server, 'POST', '/api/auth/login', { body: { email: '', password: '' } });
  assertError(empty, 400, 'VALIDATION_ERROR');
  assert.deepEqual(empty.body.error.fields, { email: 'Nhập e-mail.', password: 'Nhập mật khẩu.' });
  const wrongTypes = await api(server, 'POST', '/api/auth/login', { body: { email: 42, password: ['x'] } });
  assertError(wrongTypes, 400, 'VALIDATION_ERROR');
  assert.deepEqual(Object.keys(wrongTypes.body.error.fields).sort(), ['email', 'password']);
  const tooLong = await api(server, 'POST', '/api/auth/login', {
    body: { email: 'linh@gradstudio.test', password: 'x'.repeat(129) },
  });
  assert.equal(tooLong.body.error.fields.password, 'Mật khẩu tối đa 128 ký tự.');
  const noBody = await api(server, 'POST', '/api/auth/login');
  assertError(noBody, 400, 'VALIDATION_ERROR');
  const register = await api(server, 'POST', '/api/auth/register', {
    body: { name: '', email: 'quynhanh', password: '123' },
  });
  assertError(register, 400, 'VALIDATION_ERROR');
  assert.deepEqual(register.body.error.fields, {
    name: 'Nhập họ tên.',
    email: 'E-mail chưa đúng định dạng.',
    password: 'Mật khẩu từ 8 đến 128 ký tự.',
  });
});

test('S1 SQL injection in the sign-in fields fails and nothing answers 500', async () => {
  const before = await server.pool.query('SELECT count(*)::int AS n FROM users');
  const attacks = ["' OR '1'='1", "'; DROP TABLE users; --", "linh@gradstudio.test' --", '{"$ne": null}'];
  for (const attack of attacks) {
    for (const body of [
      { email: attack, password: attack },
      { email: 'linh@gradstudio.test', password: attack },
      { email: `${attack}@gradstudio.test`, password: 'linh-demo' },
    ]) {
      const res = await api(server, 'POST', '/api/auth/login', { body });
      assert.ok([400, 401].includes(res.status), `${JSON.stringify(body)} answered ${res.status} ${res.text}`);
      assert.equal(res.body.token, undefined);
    }
  }
  const register = await api(server, 'POST', '/api/auth/register', {
    body: { name: "'; DROP TABLE users; --", email: "x'; DROP TABLE users; --@gradstudio.test", password: 'abcdefgh1' },
  });
  assert.ok([201, 400].includes(register.status), `sign-up answered ${register.status} ${register.text}`);
  const after = await server.pool.query('SELECT count(*)::int AS n FROM users');
  assert.ok(after.rows[0].n <= before.rows[0].n + 1, 'more rows than one sign-up');
  // The table is still there and Linh still signs in.
  assert.equal(typeof (await login(server, 'linh')), 'string');
});

test('Contract 01-auth.md: every example gets the answer it shows', async () => {
  // The examples start from the seed's state (the sign-up example creates u-quynhanh, as a test above did).
  await seed(server.pool);
  const result = await new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ['tools/contract-check.mjs', '--base', server.baseUrl, '--repo', '.', '--only', '01-auth.md', '--strict-values'],
      { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (out += chunk));
    child.on('exit', (code) => resolve({ code, out }));
  });
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /examples answered as written; 0 FAIL/);
});
