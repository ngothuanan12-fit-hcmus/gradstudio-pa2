// S2 — a secret in the code (PA#4 rubric): no secret value or fallback in server/src, and without JWT_SECRET the
// server stops with a message instead of starting. The positive half starts it with JWT_SECRET and gets an answer.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Starts `node src/server.js` with this environment; answers its exit code, or the first line it prints once ready.
function run(env, { waitFor = /http:\/\/\S+/ } = {}) {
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
    const onData = (chunk) => {
      out += chunk;
      const match = out.match(waitFor);
      if (match) {
        clearTimeout(timer);
        resolve({ code: null, out, url: match[0], child });
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (chunk) => {
      out += chunk;
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, out, child: null });
    });
  });
}

test('S2 without JWT_SECRET the server stops with a message; with it, it starts and answers', async () => {
  const withoutSecret = { ...process.env, PORT: '0' };
  delete withoutSecret.JWT_SECRET;
  const stopped = await run(withoutSecret);
  assert.notEqual(stopped.code, 0, `the server did not stop without JWT_SECRET: ${stopped.out}`);
  assert.notEqual(stopped.code, 'timeout', `the server kept running without JWT_SECRET: ${stopped.out}`);
  assert.match(stopped.out, /JWT_SECRET/);

  const started = await run({ ...process.env, PORT: '0', JWT_SECRET: 'a-test-only-value-that-is-long-enough' });
  assert.ok(started.child, `the server did not start with JWT_SECRET: ${started.out}`);
  try {
    const res = await fetch(new URL('/api/khong-co-duong-nay', started.url));
    assert.equal(res.status, 404);
    assert.equal((await res.json()).error.code, 'NOT_FOUND');
  } finally {
    started.child.kill();
  }
});

test('S2 no secret value or fallback in server/src', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|mjs|cjs|json|sql)$/.test(entry.name)) files.push(full);
    }
  };
  walk(path.join(SERVER_ROOT, 'src'));
  assert.ok(
    files.some((f) => f.endsWith(path.join('src', 'config.js'))),
    'no src/config.js',
  );
  const fallback = /process\.env\.(JWT_SECRET|DATABASE_URL|SMTP_PASS|VNP_HASH_SECRET)\s*(\|\||\?\?)/;
  const connection = /postgres(ql)?:\/\/[^\s'"`:]+:[^\s'"`@]+@/;
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, fallback, `a fallback for a secret in ${file}`);
    assert.doesNotMatch(text, connection, `a connection string with a password in ${file}`);
  }
  const example = fs.readFileSync(path.join(SERVER_ROOT, '.env.example'), 'utf8');
  for (const name of ['PORT', 'DATABASE_URL', 'JWT_SECRET', 'APP_NOW']) {
    assert.match(example, new RegExp(`^${name}=`, 'm'), `${name} missing from .env.example`);
  }
});
