// Builds the Express app; src/server.js makes it listen, and the tests start it on a free port (test/helpers.js).
import express from 'express';
import { attachUser } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { apiRouter } from './routes/index.js';

export function createApp({ config, pool }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  // No CORS middleware: the client reaches /api through the Vite proxy (S3). JSON bodies up to 1 MB; broken JSON and
  // a body over the limit become 400 and 413 in the error handler.
  app.use(express.json({ limit: '1mb' }));
  // Who is calling, from the Bearer token, for every /api route (middleware/auth.js).
  app.use('/api', attachUser({ config, pool }), apiRouter({ config, pool }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
