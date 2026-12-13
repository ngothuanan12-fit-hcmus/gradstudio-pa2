// Starts the GradStudio API: `npm start` (node --env-file-if-exists=.env src/server.js). Listens on PORT on every
// interface, under /api. Stops with a message when a required setting is missing (S2).
import { createApp } from './app.js';
import { ConfigError, loadConfig } from './config.js';
import { createPool } from './db/pool.js';

let config;
try {
  config = loadConfig(process.env);
  // Both come with the sandbox account; without them no payment page can be made, so the server does not start.
  const missing = Object.entries({ VNP_TMN_CODE: config.vnpay.tmnCode, VNP_HASH_SECRET: config.vnpay.hashSecret })
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length) {
    throw new ConfigError(
      `GradStudio server: set ${missing.join(' and ')} in server/.env (copy .env.example and fill it in).`,
    );
  }
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error(error.message);
  process.exit(1);
}

const pool = createPool(config.databaseUrl);
const app = createApp({ config, pool });
const http = app.listen(config.port, () => {
  console.log(`GradStudio API on http://localhost:${http.address().port}/api`);
});

// Stops cleanly on Ctrl+C or a container stop: no new requests, then the database pool.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    http.close(() => pool.end().then(() => process.exit(0)));
  });
}
