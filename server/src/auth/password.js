// Passwords stored hashed with Node's crypto.scrypt (no package with an install script, CLAUDE.md NEVER 20).
// Stored form: scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>.
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;

// A new password gets a random salt. The seed passes its own fixed salt per demo account, so `npm run seed` gives
// the same rows every time (the demo passwords are public in BACKEND.md; a real account never gets a fixed salt).
export async function hashPassword(password, { salt = crypto.randomBytes(16) } = {}) {
  const hash = await scrypt(password, salt, KEY_LENGTH, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}

// True when `password` matches the stored hash; false for anything else, including a malformed hash.
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltText, hashText] = parts;
  const expected = Buffer.from(hashText, 'base64');
  const actual = await scrypt(password, Buffer.from(saltText, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
