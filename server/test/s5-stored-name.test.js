// S5-04b (PA#4): the server stores every preview under a name it makes up, never the client's file name.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { login, startServer } from './helpers.js';

let server;
let mai;

before(async () => {
  server = await startServer();
  mai = await login(server, 'mai');
});

after(async () => {
  await server.close();
});

const JPEG_A = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const JPEG_B = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0xff, 0xd9]);

async function upload(bytes, filename) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: 'image/jpeg' }), filename);
  const res = await fetch(`${server.baseUrl}/api/bookings/GS-1023/previews`, {
    method: 'POST',
    headers: { authorization: `Bearer ${mai}` },
    body: form,
  });
  const text = await res.text();
  return { status: res.status, text, body: text ? JSON.parse(text) : null };
}

test('S5-04b two uploads with the same client file name, and one named ../../index.js, get stored names the server made up', async () => {
  const ids = [];
  try {
    for (const [bytes, filename] of [
      [JPEG_A, 'dup.jpg'],
      [JPEG_B, 'dup.jpg'],
      [JPEG_A, '../../index.js'],
    ]) {
      const res = await upload(bytes, filename);
      assert.equal(res.status, 201, res.text);
      ids.push(res.body.id);
    }
    const { rows } = await server.pool.query(
      'SELECT id, stored_name FROM previews WHERE id = ANY($1::text[]) ORDER BY array_position($1::text[], id)',
      [ids],
    );
    const names = rows.map((row) => row.stored_name);
    assert.equal(new Set(names).size, 3);
    for (const name of names) {
      assert.notEqual(name, 'dup.jpg');
      assert.notEqual(name, 'index.js');
    }
    // Neither upload of dup.jpg overwrote the other: each stored file keeps its own bytes.
    assert.deepEqual(fs.readFileSync(path.join(server.config.uploadDir, names[0])), JPEG_A);
    assert.deepEqual(fs.readFileSync(path.join(server.config.uploadDir, names[1])), JPEG_B);
  } finally {
    const { rows } = await server.pool.query('SELECT stored_name FROM previews WHERE id = ANY($1::text[])', [ids]);
    await server.pool.query('DELETE FROM previews WHERE id = ANY($1::text[])', [ids]);
    for (const row of rows) fs.rmSync(path.join(server.config.uploadDir, row.stored_name), { force: true });
  }
});
