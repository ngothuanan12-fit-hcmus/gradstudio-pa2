// docs/api/01-auth.md: POST /api/auth/login, POST /api/auth/register, GET /api/auth/me.
import { Router } from 'express';
import { verifyPassword } from '../auth/password.js';
import { signToken } from '../auth/tokens.js';
import { createAccount, findByEmail, publicUser } from '../db/users.js';
import { conflict, invalid, unauthenticated } from '../errors.js';
import { requireSignIn } from '../middleware/auth.js';
import { accountFields, bodyOf, checkEmail } from '../validation.js';

// A hash of a password nobody has, checked when the e-mail has no account, so a wrong e-mail takes as long as a wrong
// password and gets the same answer (no way to learn which e-mails have accounts).
const NOBODY = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + 'A'.repeat(86) + '==';
const WRONG = 'E-mail hoặc mật khẩu không đúng.';

export default function authRoutes({ config, pool }) {
  const router = Router();

  router.post('/auth/login', async (req, res) => {
    const { email, password } = bodyOf(req);
    const fields = {};
    const emailProblem = checkEmail(email);
    if (emailProblem) fields.email = emailProblem;
    if (typeof password !== 'string' || password === '') fields.password = 'Nhập mật khẩu.';
    else if (password.length > 128) fields.password = 'Mật khẩu tối đa 128 ký tự.';
    if (Object.keys(fields).length) throw invalid(fields);

    const user = await findByEmail(pool, email);
    const ok = await verifyPassword(password, user?.password_hash ?? NOBODY);
    if (!user || !user.password_hash || !ok) throw unauthenticated(WRONG);
    res.json({ token: signToken(user, config), user: publicUser(user) });
  });

  router.post('/auth/register', async (req, res) => {
    const body = bodyOf(req);
    const fields = accountFields(body);
    if (Object.keys(fields).length) throw invalid(fields);
    if (await findByEmail(pool, body.email)) throw conflict('E-mail này đã có tài khoản.');
    // Always a customer: a `role` in the body is ignored (01-auth.md; Admins come from POST /api/admins).
    const user = await createAccount(pool, body, 'customer');
    res.status(201).json({ token: signToken(user, config), user: publicUser(user) });
  });

  router.get('/auth/me', requireSignIn, (req, res) => {
    res.json(publicUser(req.user));
  });

  return router;
}
