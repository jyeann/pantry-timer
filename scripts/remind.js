// One reminder run (design.md Module layout, Rule 89; ux.md J16). Default: forced (no 08:00 gate, no dedupe);
// --scheduled applies the gate and the once-per-local-date dedupe. Reads PT_ENV, PT_NOW, PT_DB_PATH, PT_OUTBOX_PATH.
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../server/config.js';
import { createClock } from '../server/clock.js';
import { openDatabase } from '../server/db.js';
import { createOutbox } from '../server/mail/outbox.js';
import { createTokenStore } from '../server/auth/tokens.js';
import { createReminderService } from '../server/services/reminders.js';
import { SETTINGS } from '../src/shared/copy.js';

/** PT_ORIGIN wins; else PT_PORT > 0 gives the loopback URL; else '' (no open-app line, nothing invented). */
function originOf(env, config) {
  if (typeof env.PT_ORIGIN === 'string' && env.PT_ORIGIN !== '') return env.PT_ORIGIN.replace(/\/+$/, '');
  return config.port > 0 ? `http://127.0.0.1:${config.port}` : '';
}

/**
 * @param {{env?: NodeJS.ProcessEnv, scheduled?: boolean}} [options]
 * @returns {{emailsWritten: number, origin: string}}
 */
export function runReminders({ env = process.env, scheduled = false } = {}) {
  const config = loadConfig(env);
  const clock = createClock({ fixed: config.now, allowOffset: false });
  const db = openDatabase(config.dbPath, { nowIso: clock.nowIso });
  try {
    const outbox = createOutbox({ path: config.outboxPath, clock });
    const tokens = createTokenStore({ db, clock });
    const origin = originOf(env, config);
    return { ...createReminderService({ db, clock, tokens, outbox, origin }).run({ scheduled }), origin };
  } finally {
    db.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const r = runReminders({ scheduled: process.argv.includes('--scheduled') });
    if (r.origin === '') process.stderr.write('No link to the app in the reminder: set PT_ORIGIN (for example http://127.0.0.1:4000) or PT_PORT.\n');
    process.stdout.write(`${SETTINGS.jobRan(r.emailsWritten)}\n`);
  } catch (err) {
    process.stderr.write(`Reminder run failed: ${err instanceof Error ? err.message : 'unknown error'}\n`);
    process.exit(1);
  }
}
