// S1 (PA#4): SQL injection safety on POST /api/bookings/:id/previews and GET /api/previews/:id (docs/api/08-jobs.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

let server;
let thao;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

function listUploads() {
  if (!fs.existsSync(server.config.uploadDir)) return [];
  return fs.readdirSync(server.config.uploadDir).sort();
}

test('S1-02 SQLi in :id of POST /api/bookings/:id/previews and GET /api/previews/:id answers 404 without DB or disk damage, with positive controls', async () => {
  const beforeFiles = listUploads();
  const beforeCount = Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count);
  let createdId = null;

  try {
    // Positive controls first so this test fails red before the preview routes exist.
    const okGet = await fetch(`${server.baseUrl}/api/previews/prv-gs-1020-1`, {
      headers: { authorization: `Bearer ${thao}` },
    });
    assert.equal(okGet.status, 200);

    const okForm = new FormData();
    okForm.append('file', new Blob([PNG_BYTES], { type: 'image/png' }), 'ok.png');
    const okPost = await fetch(`${server.baseUrl}/api/bookings/GS-1023/previews`, {
      method: 'POST',
      headers: { authorization: `Bearer ${thao}` },
      body: okForm,
    });
    const okPostText = await okPost.text();
    assert.equal(okPost.status, 201, okPostText);
    createdId = JSON.parse(okPostText).id;

    const filesAfterOk = listUploads();
    const countAfterOk = Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count);

    for (const payload of ["GS-1023' OR '1'='1", "GS-1023'; DROP TABLE previews; --"]) {
      const form = new FormData();
      form.append('file', new Blob([PNG_BYTES], { type: 'image/png' }), 'sqli.png');
      const res = await fetch(`${server.baseUrl}/api/bookings/${encodeURIComponent(payload)}/previews`, {
        method: 'POST',
        headers: { authorization: `Bearer ${thao}` },
        body: form,
      });
      const text = await res.text();
      let body = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        body = null;
      }
      assertError({ status: res.status, body, text }, 404, 'NOT_FOUND');
    }

    for (const payload of ["prv-gs-1020-1' OR '1'='1", "prv-1'; DROP TABLE previews; --"]) {
      const res = await api(server, 'GET', `/api/previews/${encodeURIComponent(payload)}`, { token: thao });
      assertError(res, 404, 'NOT_FOUND');
    }

    assert.equal(Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count), countAfterOk);
    assert.deepEqual(listUploads(), filesAfterOk);
  } finally {
    if (createdId) {
      const { rows } = await server.pool.query('SELECT stored_name FROM previews WHERE id = $1', [createdId]);
      await server.pool.query('DELETE FROM previews WHERE id = $1', [createdId]);
      if (rows[0]) {
        const full = path.join(server.config.uploadDir, rows[0].stored_name);
        if (fs.existsSync(full)) fs.unlinkSync(full);
      }
    }
    assert.equal(Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count), beforeCount);
    assert.deepEqual(listUploads(), beforeFiles);
  }
});
