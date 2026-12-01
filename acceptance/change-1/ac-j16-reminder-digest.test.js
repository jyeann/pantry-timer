// ux.md AC-J16 Daily reminder digest (SC16); design.md Rules 87 to 90.
// One server per test: each test owns its outbox and reminder_sends rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  startApp, newPage, expect, TEST_OPTS, plusDays, request, apiSignup, twoMemberHousehold, outbox, useSession,
} from './helpers.js';

const run = promisify(execFile);
const REMIND = fileURLToPath(new URL('../../scripts/remind.js', import.meta.url));

async function withApp(fn) {
  const app = await startApp();
  try { await fn(app); } finally { await app.close(); }
}

async function addItem(client, name, n) {
  const res = await client.post('/api/items', { name, expiry: plusDays(n) });
  assert.equal(res.status, 201, `add ${name}: ${JSON.stringify(res.body)}`);
  return res.body.item;
}

async function setWindow(client, days) {
  const res = await client.patch('/api/me', { eatFirstDays: days });
  assert.equal(res.status, 200, `window ${days}: ${JSON.stringify(res.body)}`);
}

/** Reminder messages written after `beforeIds` (outbox is newest first). */
async function newReminders(app, beforeIds = new Set()) {
  return (await outbox(app)).filter((m) => m.kind === 'reminder' && !beforeIds.has(m.id));
}

async function outboxIds(app) {
  return new Set((await outbox(app)).map((m) => m.id));
}

/** ux.md J16: the dev button "Run reminder job now" on /dev/outbox. */
async function runJobFromDevPage(app) {
  const t = await newPage(app, { goto: '/dev/outbox' });
  await t.page.getByRole('button', { name: 'Run reminder job now', exact: true }).click();
  return t;
}

test('the reminder job writes one email per member listing only items within that member\'s window', TEST_OPTS, () => withApp(async (app) => {
  // 1. Ana window 3, Sam window 5, both with reminders on (default on, design.md data model reminders_on DEFAULT 1).
  const { ana, sam } = await twoMemberHousehold(app);
  await setWindow(ana, 3);
  await setWindow(sam, 5);
  assert.equal(ana.me.user.remindersOn, true);
  assert.equal(sam.me.user.remindersOn, true);
  const milk = await addItem(ana, 'Milk', 2);
  const yogurt = await addItem(ana, 'Yogurt', 5);
  const before = await outboxIds(app);

  // 2. Click "Run reminder job now". Expect 2 emails.
  const t = await runJobFromDevPage(app);
  await expect(t.page.getByText('Reminder job ran: 2 emails written.', { exact: true })).toBeVisible(); // ux.md J16, design.md Rule 89
  const mails = await newReminders(app, before);
  assert.equal(mails.length, 2, 'one email per member with due items');
  const toAna = mails.filter((m) => m.to === 'ana@test.local');
  const toSam = mails.filter((m) => m.to === 'sam@test.local');
  assert.equal(toAna.length, 1);
  assert.equal(toSam.length, 1);
  // Ana's lists "Milk, 2 days left" without Yogurt (ux.md AC-J16.2).
  assert.match(toAna[0].text, /^Milk, 2 days left$/m);
  assert.doesNotMatch(toAna[0].text, /Yogurt/);
  // Sam's lists both; subject "Eat first today: N items" (ux.md J16).
  assert.equal(toSam[0].subject, 'Eat first today: 2 items');
  assert.match(toSam[0].text, /^Milk, 2 days left$/m);
  assert.match(toSam[0].text, /^Yogurt, 5 days left$/m);
  assert.ok(toSam[0].text.indexOf('Milk') < toSam[0].text.indexOf('Yogurt'), 'sorted soonest first (design.md Rule 88)');
  // Every reminder ends with the link "Turn off these reminders" (ux.md J17.2, design.md Rule 90).
  for (const m of mails) {
    assert.equal(m.links.at(-1).text, 'Turn off these reminders');
    assert.match(m.links.at(-1).href, /^\/reminders\/off\?token=[A-Za-z0-9_-]{20,64}$/);
  }
  // The dev page shows the emails as text (ux.md Screens "/dev/outbox").
  await t.page.reload();
  await expect(t.page.getByText('Eat first today: 2 items').first()).toBeVisible();

  // 3. Remove both items and run the job. Expect "Reminder job ran: 0 emails written."
  for (const item of [milk, yogurt]) {
    const res = await ana.del(`/api/items/${item.id}`);
    assert.equal(res.status, 204);
  }
  const before2 = await outboxIds(app);
  await t.page.getByRole('button', { name: 'Run reminder job now', exact: true }).click();
  await expect(t.page.getByText('Reminder job ran: 0 emails written.', { exact: true })).toBeVisible(); // ux.md J16, AC-J16.3
  assert.equal((await newReminders(app, before2)).length, 0, 'nothing due, no email written');
  await t.close();
}));

test('due items and phrases are counted in each member\'s own time zone', TEST_OPTS, () => withApp(async (app) => {
  // ux.md J16 "counted in that member's time zone"; design.md Rule 88 todayInZone(now, user.time_zone).
  // Server now 2026-06-15T16:00Z is 2026-06-15 12:00 in New York and 2026-06-16 06:00 in Pacific/Kiritimati (UTC+14).
  const { ana, sam } = await twoMemberHousehold(app, {
    sam: { email: 'sam@test.local', displayName: 'Sam', timeZone: 'Pacific/Kiritimati' },
  });
  await setWindow(ana, 3);
  await setWindow(sam, 4);
  await addItem(ana, 'Milk', 2);
  await addItem(ana, 'Yogurt', 5);
  const before = await outboxIds(app);
  const res = await request(app, 'POST', '/dev/api/reminders/run');
  assert.equal(res.status, 200);
  assert.equal(res.body.emailsWritten, 2); // design.md API "Dev and test only"
  const mails = await newReminders(app, before);
  const toAna = mails.find((m) => m.to === 'ana@test.local');
  const toSam = mails.find((m) => m.to === 'sam@test.local');
  assert.match(toAna.text, /^Milk, 2 days left$/m);
  assert.doesNotMatch(toAna.text, /Yogurt/);
  // In Sam's zone it is already 2026-06-16: Milk has 1 day left, Yogurt 4 (inside Sam's window 4).
  assert.match(toSam.text, /^Milk, 1 day left$/m);
  assert.match(toSam.text, /^Yogurt, 4 days left$/m);
}));

test('the scheduled run waits for 08:00 local time and sends at most once per local date', TEST_OPTS, () => withApp(async (app) => {
  // design.md Rule 89 (scheduled: 08:00 gate, dedupe through reminder_sends); ux.md J16 `node scripts/remind.js`.
  const { ana } = await twoMemberHousehold(app);
  await addItem(ana, 'Milk', 1);
  const env = { ...process.env, PT_ENV: 'test', PT_DB_PATH: app.dbPath, PT_OUTBOX_PATH: app.outboxPath };
  const scheduled = (now) => run(process.execPath, ['--no-warnings', REMIND, '--scheduled'], { env: { ...env, PT_NOW: now }, timeout: 60000 });

  const ids0 = await outboxIds(app);
  await scheduled('2026-06-15T11:30:00.000Z'); // 07:30 in New York: before 08:00, nothing sent
  assert.equal((await newReminders(app, ids0)).length, 0, 'no email before 08:00 local time');

  await scheduled('2026-06-15T12:30:00.000Z'); // 08:30 in New York
  const first = await newReminders(app, ids0);
  assert.deepEqual(first.map((m) => m.to).sort(), ['ana@test.local', 'sam@test.local']);

  const ids1 = await outboxIds(app);
  await scheduled('2026-06-15T20:00:00.000Z'); // same local date again
  assert.equal((await newReminders(app, ids1)).length, 0, 'second scheduled run on the same local date writes nothing');

  await scheduled('2026-06-16T12:30:00.000Z'); // next local date
  assert.equal((await newReminders(app, ids1)).length, 2, 'next local date sends again');

  // Forced run: no gate and no dedupe (design.md Rule 89).
  const ids2 = await outboxIds(app);
  const forced = await request(app, 'POST', '/dev/api/reminders/run');
  assert.equal(forced.status, 200);
  assert.equal((await newReminders(app, ids2)).length, 2);
}));

test('on Free no reminder is written and the reminders settings say they need the Household plan', TEST_OPTS, () => withApp(async (app) => {
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await addItem(ana, 'Milk', 1);
  const before = await outboxIds(app);
  const res = await request(app, 'POST', '/dev/api/reminders/run');
  assert.equal(res.status, 200);
  assert.equal(res.body.emailsWritten, 0); // design.md Rule 87 "On Free no email is written"
  assert.equal((await newReminders(app, before)).length, 0);

  const t = await newPage(app);
  await useSession(t, ana);
  await t.page.goto('/settings/reminders');
  await expect(t.page.getByText('Email reminders need the Household plan.', { exact: true })).toBeVisible(); // ux.md J16
  await t.close();
}));
