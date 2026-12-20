// Data access for accounts. Every value goes in as a parameter (S1).
import { hashPassword } from '../auth/password.js';
import { conflict } from '../errors.js';

export const publicUser = (row) => ({ id: row.id, name: row.name, email: row.email, role: row.role });

// The account for this e-mail, compared without case, with its password hash; null when there is none.
export async function findByEmail(pool, email) {
  const { rows } = await pool.query(
    'SELECT id, name, email, role, password_hash FROM users WHERE lower(email) = lower($1)',
    [email],
  );
  return rows[0] ?? null;
}

// Every Admin account, in the order they were created (10-admin.md); never the password hash.
export async function listAdmins(pool) {
  const { rows } = await pool.query("SELECT id, name, email FROM users WHERE role = 'admin' ORDER BY created_at, id");
  return rows;
}

// How many ids one new account may try: two sign-ups at the same moment whose e-mails share what comes before the @
// can pick the same free id, and the one that loses tries the next.
const ID_TRIES = 10;

// The first free id for this short name: u-<short>, then u-<short>-2, -3 …
async function freeId(pool, short) {
  const { rows } = await pool.query('SELECT id FROM users WHERE id = $1 OR id LIKE $2', [`u-${short}`, `u-${short}-%`]);
  const used = new Set(rows.map((r) => r.id));
  let id = `u-${short}`;
  for (let n = 2; used.has(id); n++) id = `u-${short}-${n}`;
  return id;
}

// A new account with this role (the caller decides the role, never the body). The id is u-<the e-mail's local part>,
// made safe, with -2, -3 … when it is taken (01-auth.md, as the PA#3 mock). An e-mail already used answers 409.
export async function createAccount(pool, { name, email, password }, role) {
  const short = email
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-');
  const passwordHash = await hashPassword(password);
  for (let attempt = 1; ; attempt++) {
    const id = await freeId(pool, short);
    try {
      const { rows } = await pool.query(
        'INSERT INTO users (id, name, email, password_hash, role) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role',
        [id, name.trim(), email, passwordHash, role],
      );
      return rows[0];
    } catch (error) {
      if (error.code !== '23505') throw error;
      // The unique index on lower(email): this e-mail has an account, perhaps made a moment ago.
      if (error.constraint === 'users_email_lower') throw conflict('E-mail này đã có tài khoản.');
      // The primary key: another account took this id since freeId looked; try the next free one.
      if (error.constraint !== 'users_pkey' || attempt >= ID_TRIES) throw error;
    }
  }
}
