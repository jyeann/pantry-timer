// Product entry (design.md Module layout, Rules 31, 97, 100): `node scripts/serve.js` prints
// "Serving at http://127.0.0.1:<port>". Configuration comes from PT_* environment variables; a failed
// start-up guard exits with code 1 before listening.
import { fileURLToPath } from 'node:url';
import { startServer } from '../server/main.js';

/**
 * Kept from the base entry: start a server and resolve the http.Server.
 * @param {number} [port] overrides PT_PORT
 * @param {Parameters<typeof startServer>[0]} [options]
 */
export async function start(port, options = {}) {
  const app = await startServer({ ...options, port });
  return app.server;
}

/** PT_PORT wins; the base entry's PORT and first argument still work. */
function portFromCli() {
  if (process.env.PT_PORT) return undefined;
  const raw = process.env.PORT || process.argv[2];
  return raw === undefined || raw === '' ? undefined : raw;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let app;
  try {
    // Rule 60: the process entry logs one JSON line per request in every mode, test included.
    app = await startServer({ port: portFromCli(), log: (line) => process.stdout.write(`${line}\n`) });
  } catch (err) {
    process.stderr.write(`Pantry Timer did not start: ${err instanceof Error ? err.message : 'unknown error'}\n`);
    process.exit(1);
  }
  process.stdout.write(`Serving at ${app.origin}\n`);
  const shutdown = () => { app.close().then(() => process.exit(0)); };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
