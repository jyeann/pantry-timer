// Round 2 (code review MEDIUM): scripts/remind.js must not invent port 4000. The "Open Pantry Timer: <origin>/app" line
// uses PT_ORIGIN; without PT_ORIGIN and without PT_PORT > 0 there is no open-app line and the CLI prints a one-line note
// on stderr. (PT_PORT > 0 giving http://127.0.0.1:<port> follows the old fallback minus the invented 4000; flagged as an
// assumption in the report.) Runs the CLI as acceptance/change-1/ac-j16 does.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { startApp, apiSignup, upgrade, plusDays, outboxMessage, SERVER_NOW } from '../acceptance/change-1/helpers.js';

const run = promisify(execFile);
const REMIND = fileURLToPath(new URL('../scripts/remind.js', import.meta.url));
const apps = [];
after(async () => { for (const a of apps) await a.close(); });

async function setup(email) {
  const app = await startApp();
  apps.push(app);
  const ana = await apiSignup(app, { email, displayName: 'Ana' });
  await upgrade(ana); // reminders are Household-only (design.md Rule 87)
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(2) })).status, 201);
  return app;
}

async function remind(app, extra) {
  const env = { PATH: process.env.PATH, PT_ENV: 'test', PT_NOW: SERVER_NOW, PT_DB_PATH: app.dbPath, PT_OUTBOX_PATH: app.outboxPath, ...extra };
  return run(process.execPath, ['--no-warnings', REMIND], { env, timeout: 60000 });
}

test('with PT_ORIGIN the reminder ends with "Open Pantry Timer: <PT_ORIGIN>/app"', async () => {
  const app = await setup('ana@test.local');
  await remind(app, { PT_ORIGIN: 'http://127.0.0.1:5555' });
  const mail = await outboxMessage(app, { kind: 'reminder', to: 'ana@test.local' });
  assert.ok(mail.text.trimEnd().endsWith('Open Pantry Timer: http://127.0.0.1:5555/app'), mail.text);
});

test('without PT_ORIGIN and PT_PORT the reminder has no open-app line and no invented port 4000, and stderr has a one-line note', async () => {
  const app = await setup('ana@test.local');
  const { stderr } = await remind(app, {});
  const mail = await outboxMessage(app, { kind: 'reminder', to: 'ana@test.local' });
  assert.doesNotMatch(mail.text, /Open Pantry Timer/);
  assert.doesNotMatch(mail.text, /:4000/);
  assert.match(mail.text, /^Milk, 2 days left$/m); // the reminder itself is still written
  assert.match(stderr.trim(), /^[^\n]+$/, `exactly one non-empty stderr line, got ${JSON.stringify(stderr)}`);
  assert.match(stderr, /PT_ORIGIN/, 'the note says what to set');
});

test('with PT_PORT > 0 and no PT_ORIGIN the link uses that port on 127.0.0.1', async () => {
  const app = await setup('ana@test.local');
  await remind(app, { PT_PORT: '6123' });
  const mail = await outboxMessage(app, { kind: 'reminder', to: 'ana@test.local' });
  assert.ok(mail.text.trimEnd().endsWith('Open Pantry Timer: http://127.0.0.1:6123/app'), mail.text);
});
