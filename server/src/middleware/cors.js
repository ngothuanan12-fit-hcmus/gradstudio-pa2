// S3: the one origin in CORS_ORIGIN may call the API from a browser. Only a request whose Origin is exactly that
// value gets it back in Access-Control-Allow-Origin; any other origin gets no CORS header. With CORS_ORIGIN empty or
// "*", no CORS header at all: never "*", never another origin echoed, never Allow-Credentials (the token travels in
// the Authorization header, not in a cookie).
const METHODS = 'GET, POST, PUT, PATCH';
const HEADERS = 'Authorization, Content-Type';

export function cors(allowedOrigin) {
  const allowed = allowedOrigin && allowedOrigin !== '*' ? allowedOrigin : null;
  return (req, res, next) => {
    if (!allowed) return next();
    // The answer depends on the Origin header, so a cache must keep one copy per origin.
    res.vary('Origin');
    if (req.get('origin') !== allowed) return next();
    res.set('Access-Control-Allow-Origin', allowed);
    // A preflight from the allowed origin is answered here, before any route.
    if (req.method === 'OPTIONS' && req.get('access-control-request-method')) {
      res.set('Access-Control-Allow-Methods', METHODS);
      res.set('Access-Control-Allow-Headers', HEADERS);
      return res.status(204).end();
    }
    return next();
  };
}
