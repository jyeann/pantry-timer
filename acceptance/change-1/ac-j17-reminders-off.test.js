// ux.md AC-J17 Turn reminders off (SC17); design.md Rule 90, API POST /api/reminders/off.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, plusDays, request, twoMemberHousehold, outbox, useSession,
} from './helpers.js';

let app;
let ana;
let sam;
before(async () => {
  app = await startApp();
  ({ ana, sam } = await twoMemberHousehold(app));
  // Milk +1 is due for both members at the default window 3 (ux.md J18 default 3).
  const res = await ana.post('/api/items', { name: 'Milk', expiry: plusDays(1) });
  assert.equal(res.status, 201);
});
after(() => app?.close());

async function outboxIds() {
  return new Set((await outbox(app)).map((m) => m.id));
}
async function remindersSince(ids) {
  return (await outbox(app)).filter((m) => m.kind === 'reminder' && !ids.has(m.id));
}

const SWITCH_LABEL = /Email me a daily list of what to eat first/; // ux.md J17.1
// Accessible name contains the state word "Off" exactly once and no "On" (ux.md J17.1, AC-J17.1).
const NAME_OFF_ONCE = /^(?!.*\bOff\b.*\bOff\b)(?!.*\bOn\b).*\bOff\b/s;
const NAME_ON_ONCE = /^(?!.*\bOn\b.*\bOn\b)(?!.*\bOff\b).*\bOn\b/s;

test('turning the switch off or using the email link stops that member\'s reminders', TEST_OPTS, async () => {
  const t = await newPage(app);
  await useSession(t, ana);
  await t.page.goto('/settings/reminders');
  const sw = t.page.getByRole('switch', { name: SWITCH_LABEL });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(sw).toHaveAccessibleName(NAME_ON_ONCE);
  await expect(t.page.getByText('Sent at 08:00 your time (America/New_York).', { exact: true })).toBeVisible(); // ux.md J17.1, <zone> = Ana's zone
  // 1. Ana turns the switch Off.
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(sw).toHaveAccessibleName(NAME_OFF_ONCE);
  await expect(t.page.getByText('Saved.', { exact: true })).toBeVisible(); // ux.md J17.1
  // Still off after a reload (saved on the server).
  await t.page.reload();
  await expect(t.page.getByRole('switch', { name: SWITCH_LABEL })).toHaveAttribute('aria-checked', 'false');
  await t.close();

  // Run the job. Expect no email to Ana and one to Sam.
  const ids = await outboxIds();
  const res = await request(app, 'POST', '/dev/api/reminders/run');
  assert.equal(res.status, 200);
  const mails = await remindersSince(ids);
  assert.equal(mails.filter((m) => m.to === 'ana@test.local').length, 0, 'no email to Ana');
  assert.equal(mails.filter((m) => m.to === 'sam@test.local').length, 1, 'one email to Sam');

  // 2. Open Sam's "Turn off these reminders" link while signed out.
  const link = mails.find((m) => m.to === 'sam@test.local').links.find((l) => l.text === 'Turn off these reminders');
  assert.ok(link, 'reminder email has the link "Turn off these reminders" (ux.md J17.2)');

  const off = await newPage(app); // new context: no session cookie
  await off.page.goto(link.href);
  await expect(off.page.getByText('Reminders are off for sam@test.local. You can turn them back on in Settings.', { exact: true })).toBeVisible(); // ux.md J17.2
  assert.notEqual(new URL(off.page.url()).pathname, '/signin', 'no sign-in needed');
  await off.close();
  assert.equal((await sam.refresh()).me.user.remindersOn, false);

  // Run the job. Expect 0 emails.
  const ids2 = await outboxIds();
  const dev = await newPage(app, { goto: '/dev/outbox' });
  await dev.page.getByRole('button', { name: 'Run reminder job now', exact: true }).click();
  await expect(dev.page.getByText('Reminder job ran: 0 emails written.', { exact: true })).toBeVisible(); // ux.md J16
  assert.equal((await remindersSince(ids2)).length, 0);
  await dev.close();
});

test('an unknown unsubscribe token is refused with 400 token_invalid', TEST_OPTS, async () => {
  // design.md API POST /api/reminders/off; text is NEW copy (Open question 10), so only code and status.
  const res = await request(app, 'POST', '/api/reminders/off', { body: { token: 'x'.repeat(43) } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, 'token_invalid');
});
