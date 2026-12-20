// 10-admin.md, GET /api/admins: "Every Admin account, in the order they were created". Added after the code: without
// ORDER BY the list still came back in creation order, because the rows sat in the table in that order; here the
// oldest account is stored last, so only an order by creation time gives the right list.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const superadmin = await login(server, 'superadmin');

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}

test('Admin GET /api/admins follows the creation time, not where the rows are stored or their ids', async () => {
  const zz = ok(
    await api(server, 'POST', '/api/admins', {
      token: superadmin,
      body: { name: 'Zz Admin', email: 'zz@gradstudio.test', password: 'zz-demo-2026' },
    }),
    201,
  );
  // An Admin made before everyone else (an account brought over from an older list), written to the table last.
  await server.pool.query(
    `INSERT INTO users (id, name, email, password_hash, role, created_at)
     VALUES ('u-zold', 'Admin cũ', 'zold@gradstudio.test', NULL, 'admin', '2020-01-01T00:00:00+07:00')`,
  );
  const thao = { id: 'u-thao', name: 'Thảo', email: 'thao@gradstudio.test' };
  const oldest = { id: 'u-zold', name: 'Admin cũ', email: 'zold@gradstudio.test' };
  assert.deepEqual(ok(await api(server, 'GET', '/api/admins', { token: superadmin })), [oldest, thao, zz]);
});
