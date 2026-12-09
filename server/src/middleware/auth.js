// Who is calling, for every route (README "Who is calling"). attachUser runs once for the whole API; each route then
// says what it needs with requireSignIn or requireRole. The role comes from the signed token, never from the body or
// the URL. Shared by every resource router:
//   router.get('/api/bookings', requireSignIn, handler)            any signed-in user (401 without a valid token)
//   router.post('/api/bookings', requireRole('admin'), handler)    401 without a token, 403 for another role
// In a handler, req.user is { id, name, email, role }, or null for a visitor.
import { verifyToken } from '../auth/tokens.js';
import { forbidden, unauthenticated } from '../errors.js';

export function attachUser({ config, pool }) {
  return async (req, res, next) => {
    req.user = null;
    const header = req.get('authorization');
    if (!header) return next();
    const match = /^Bearer ([^\s]+)$/.exec(header);
    const claims = match && verifyToken(match[1], config);
    if (!claims) {
      // A token the API does not accept: a visitor for public endpoints, 401 for the others (requireSignIn).
      req.badToken = true;
      return next();
    }
    // The account must still exist and still be able to sign in; the role stays the token's.
    const { rows } = await pool.query('SELECT id, name, email FROM users WHERE id = $1 AND password_hash IS NOT NULL', [
      claims.sub,
    ]);
    if (!rows[0]) {
      req.badToken = true;
      return next();
    }
    req.user = { ...rows[0], role: claims.role };
    return next();
  };
}

export function requireSignIn(req, res, next) {
  if (!req.user) return next(unauthenticated());
  return next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthenticated());
    if (!roles.includes(req.user.role)) return next(forbidden());
    return next();
  };
}
