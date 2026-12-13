// S2 — the VNPay signing secret (06-payments.md): without VNP_HASH_SECRET the server stops with a message naming it,
// instead of starting and signing with nothing. The positive half starts it with a test-only value and gets an answer.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { VNP } from './vnpay.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Starts `node src/server.js` with this environment; answers its exit code, or its address once it is ready.
function run(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['src/server.js'], {
      cwd: SERVER_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve({ code: 'timeout', out, child: null });
    }, 15000);
    child.stdout.on('data', (chunk) => {
      out += chunk;
      const match = out.match(/http:\/\/\S+/);
      if (match) {
        clearTimeout(timer);
        resolve({ code: null, out, url: match[0], child });
      }
    });
    child.stderr.on('data', (chunk) => {
      out += chunk;
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, out, child: null });
    });
  });
}

test('S2 without VNP_HASH_SECRET the server stops with a message; with it, it starts and answers', async () => {
  const base = { ...process.env, ...VNP, PORT: '0', JWT_SECRET: 'a-test-only-value-that-is-long-enough' };
  const without = { ...base };
  delete without.VNP_HASH_SECRET;
  const stopped = await run(without);
  if (stopped.child) stopped.child.kill();
  assert.ok(!stopped.child, `the server started without VNP_HASH_SECRET: ${stopped.out}`);
  assert.notEqual(stopped.code, 'timeout', `the server kept running without VNP_HASH_SECRET: ${stopped.out}`);
  assert.notEqual(stopped.code, 0, `the server did not stop with an error: ${stopped.out}`);
  assert.match(stopped.out, /VNP_HASH_SECRET/);

  const started = await run(base);
  assert.ok(started.child, `the server did not start with VNP_HASH_SECRET: ${started.out}`);
  try {
    const res = await fetch(new URL('/api/khong-co-duong-nay', started.url));
    assert.equal(res.status, 404);
  } finally {
    started.child.kill();
  }
});
