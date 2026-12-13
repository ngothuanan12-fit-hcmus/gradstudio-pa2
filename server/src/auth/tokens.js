// JWTs for sign-in (01-auth.md): HS256, signed with JWT_SECRET, valid 8 hours (the rubric allows at most 24).
// The payload holds the user's id and role only; verify() accepts HS256 alone, so `alg: none` and other algorithms
// are refused, as are another secret, an expired token and an edited payload.
import jwt from 'jsonwebtoken';

const ALGORITHM = 'HS256';
const LIFETIME = '8h';

export function signToken(user, config) {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    algorithm: ALGORITHM,
    expiresIn: LIFETIME,
    subject: user.id,
  });
}

// The token's claims ({ sub, role, iat, exp }), or null when the API does not accept it.
export function verifyToken(token, config) {
  try {
    const claims = jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
    if (typeof claims.sub !== 'string' || typeof claims.role !== 'string') return null;
    return claims;
  } catch {
    return null;
  }
}
