// Follow-up checks for the open QA and review items of change run 1 (reviews.md rows 5 and 11; brief.md "tape above each name").
// Journeys start at the entry page (/app with a session, or an emailed link) and reach every other screen by clicking
// (docs/product/pantry-timer/changes/1/retro.md rule). Every check ends with t.close() (AC-J23).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  startApp, newPage, expect, TEST_OPTS, PASSWORD, plusDays, signup, add, apiSignup, upgrade, useSession,
  outboxLink, outboxMessage, twoMemberHousehold, request, statusRegion,
} from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(async () => { await app?.close(); });

let n = 0;
const uniq = (p) => `${p}-${(n += 1)}@test.local`;

const accountButton = (page, name = 'Ana') => page.getByRole('button', { name: `Account: ${name}`, exact: true }); // ux.md J4.1
/** A visible account-menu entry by name; the amendment does not fix its role (ux.md Navigation and confirmation). */
const menuItem = (page, name) => page.getByRole('menuitem', { name, exact: true })
  .or(page.getByRole('link', { name, exact: true }))
  .or(page.getByRole('button', { name, exact: true }))
  .filter({ visible: true })
  .first();

/** Entry page /app with a session, then the account menu entry by click (no page.goto to /settings/*). */
async function openFromMenu(t, client, entry, name = 'Ana') {
  await useSession(t, client);
  await t.page.goto('/app'); // entry page of a signed-in person
  await expect(t.page.getByRole('heading', { level: 1 })).toBeVisible();
  await accountButton(t.page, name).click();
  await menuItem(t.page, entry).click();
}

// ---------------------------------------------------------------------------------------------------------------
// a. reviews.md row 5: the "You joined ..." notice is announced to screen readers (status region) AND visible.

test('after signing up through an invite, "You joined Ana\'s household." is visible and announced in the status region', TEST_OPTS, async () => {
  const anaEmail = uniq('ana-join');
  const samEmail = uniq('sam-join');
  const ana = await apiSignup(app, { email: anaEmail, displayName: 'Ana' });
  await upgrade(ana);
  assert.equal((await ana.post('/api/household/invites', { email: samEmail })).status, 201);
  const href = await outboxLink(app, null, undefined, { kind: 'invite', to: samEmail });

  const t = await newPage(app);
  const { page } = t;
  await page.goto(href); // a link the person was given (emailed invite)
  await page.getByRole('link', { name: 'Sign up to join' }).or(page.getByRole('button', { name: 'Sign up to join' })).click();
  await page.waitForURL((u) => u.pathname === '/signup');
  await signup(page, samEmail, PASSWORD, 'Sam');
  await page.waitForURL((u) => u.pathname === '/app');

  const text = "You joined Ana's household.";
  // Visible banner (ux.md J10.4), first match in document order is the banner (the status region is visually hidden).
  await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
  // reviews.md row 5: the sentence must also reach the status region (role=status) so screen readers announce it.
  const inStatus = statusRegion(page).filter({ hasText: text });
  await expect(inStatus, 'reviews.md row 5: the notice is announced in the status region').not.toHaveCount(0);
  assert.ok((await inStatus.count()) >= 1);
  await t.close();
});

// ---------------------------------------------------------------------------------------------------------------
// b. reviews.md row 11: members table at 1280 wide has no word broken mid-word.

test('the members table at 1280 wide breaks no word in a header or cell and the page does not scroll sideways', TEST_OPTS, async () => {
  const { ana } = await twoMemberHousehold(app, {
    ana: { email: uniq('ana-tbl'), displayName: 'Ana' },
    sam: { email: uniq('sam-tbl'), displayName: 'Sam' },
  });
  const t = await newPage(app, { viewport: { width: 1280, height: 800 } });
  const { page } = t;
  await openFromMenu(t, ana, 'Household');
  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Joined', exact: true })).toBeVisible(); // ux.md J11.1 columns

  // Measurement: for every whitespace-delimited word in every th/td text node of the visible table, build a Range around
  // just that word and read getClientRects(). A word drawn on one line has rects on a single line (same top, +/-2px);
  // a word broken mid-word (overflow-wrap:anywhere in a squeezed column) yields rects at two or more different tops.
  // Words that merely wrap BETWEEN words are fine: each word is measured alone.
  const broken = await table.evaluate((tbl) => {
    const out = [];
    const walker = document.createTreeWalker(tbl, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!el.closest('th,td') || el.closest('.sr, caption')) continue; // caption is visually hidden
      const re = /\S+/g;
      let m;
      while ((m = re.exec(node.data))) {
        const r = document.createRange();
        r.setStart(node, m.index);
        r.setEnd(node, m.index + m[0].length);
        const lines = new Set([...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top / 4)));
        if (lines.size > 1) out.push(m[0]);
      }
    }
    return out;
  });
  assert.deepEqual(broken, [], 'reviews.md row 11: words broken across lines in the members table');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, `no horizontal page scroll at 1280 (overflow ${overflow}px)`); // ux.md "Width" rules, reviews.md row 11
  await t.close();
});

// ---------------------------------------------------------------------------------------------------------------
// c. brief.md "tape above each name": in the list the time-left strip sits above the item name.

for (const width of [375, 1280]) {
  test(`in the list at ${width} wide the tape (time left) sits above the item name`, TEST_OPTS, async () => {
    const ana = await apiSignup(app, { email: uniq(`ana-tape${width}`), displayName: 'Ana' });
    const t = await newPage(app, { viewport: { width, height: 800 } });
    const { page } = t;
    await useSession(t, ana);
    await page.goto('/app'); // entry page
    await add(page, 'Milk', 10);
    const row = page.getByRole('listitem').filter({ hasText: 'Milk' });
    await expect(row).toHaveCount(1);
    // No role exists for these two pieces, so they are found by their text: the name is exactly "Milk"; the tape is the
    // phrase "10 days left" (ux.md J6 phrases "N days left"; design.md Rule 71). No class selectors are used.
    const name = row.getByText('Milk', { exact: true });
    const tape = row.getByText(/^\d+ days? left$/);
    await expect(name).toBeVisible();
    await expect(tape).toBeVisible();
    const nb = await name.boundingBox();
    const tb = await tape.boundingBox();
    // brief.md "tape above each name": tape bottom <= name top (+1px tolerance for the slight rotation).
    assert.ok(tb.y + tb.height <= nb.y + 1, `brief.md: tape bottom ${tb.y + tb.height} must be above name top ${nb.y} at ${width}px`);
    await t.close();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// d. reviews.md row 11: Reminders shows On on Free.

test('on Free the Reminders switch shows Off, and on Household with reminders on it shows On', TEST_OPTS, async () => {
  const free = await apiSignup(app, { email: uniq('ana-free-rem'), displayName: 'Ana' });
  const t = await newPage(app);
  await openFromMenu(t, free, 'Reminders');
  await expect(page_h1(t)).toBeVisible();
  const sw = t.page.getByRole('switch');
  await expect(sw).toBeVisible();
  // ux.md J16/J17: "Email reminders need the Household plan." on Free, so the switch must not claim On (reviews.md row 11).
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(sw).toHaveAccessibleName(/\bOff\b/);
  await expect(sw).not.toHaveAccessibleName(/\bOn\b/);
  await expect(t.page.getByText('On', { exact: true })).toHaveCount(0);
  await t.close();

  const paid = await apiSignup(app, { email: uniq('ana-paid-rem'), displayName: 'Ana' });
  await upgrade(paid);
  assert.equal(paid.me.user.remindersOn, true); // design.md data model reminders_on DEFAULT 1 (ac-j16 setup)
  const t2 = await newPage(app);
  await openFromMenu(t2, paid, 'Reminders');
  const sw2 = t2.page.getByRole('switch');
  await expect(sw2).toHaveAttribute('aria-checked', 'true'); // ux.md J17.1, AC-J17 (default on on Household)
  await expect(sw2).toHaveAccessibleName(/\bOn\b/);
  await t2.close();
});

const page_h1 = (t) => t.page.getByRole('heading', { level: 1 });

// ---------------------------------------------------------------------------------------------------------------
// e. reviews.md row 11: duplicate TEST MODE text on the checkout page.

test('the checkout page shows the text "TEST MODE" exactly once', TEST_OPTS, async () => {
  const ana = await apiSignup(app, { email: uniq('ana-checkout'), displayName: 'Ana' });
  const t = await newPage(app);
  const { page } = t;
  await openFromMenu(t, ana, 'Plan and billing');
  await page.getByRole('button', { name: 'Upgrade to Household, $3 a month' }).or(page.getByRole('link', { name: 'Upgrade to Household, $3 a month' })).click();
  await expect(page.getByRole('region', { name: 'Test mode' })).toContainText('TEST MODE. No card is taken and nothing is charged.'); // ux.md J14.2
  // Case-sensitive match so the "TEST BUILD" footer and "Test mode" labels do not count.
  const visible = page.getByText(/TEST MODE/).filter({ visible: true });
  await expect(visible, 'reviews.md row 11: one visible TEST MODE text, not banner plus repeat paragraph').toHaveCount(1);
  // The confirm button still describes the no-charge fact (ux.md AC-J14.2 "accessible description ... no charge").
  await expect(page.getByRole('button', { name: 'Confirm test upgrade', exact: true })).toHaveAccessibleDescription(/No card is taken|nothing is charged/);
  await t.close();
});

// ---------------------------------------------------------------------------------------------------------------
// f. reviews.md row 11: the reminder email lists dates and has an absolute link to the app (API level).

/** Ways an email may spell the date `iso` (YYYY-MM-DD); the spec fixes no format, so any common one passes. */
function dateSpellings(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const fmt = (opts) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...opts }).format(date);
  return [
    iso,
    `${m}/${d}/${y}`,
    `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`,
    fmt({ year: 'numeric', month: 'short', day: 'numeric' }),
    fmt({ year: 'numeric', month: 'long', day: 'numeric' }),
    `${d} ${fmt({ month: 'short' })} ${y}`,
    `${d} ${fmt({ month: 'long' })} ${y}`,
  ];
}

test('the reminder email lists each item\'s expiry date and an absolute link to open the app', TEST_OPTS, async () => {
  const anaEmail = uniq('ana-mail');
  const { ana } = await twoMemberHousehold(app, {
    ana: { email: anaEmail, displayName: 'Ana' },
    sam: { email: uniq('sam-mail'), displayName: 'Sam' },
  });
  assert.equal((await ana.post('/api/items', { name: 'Milk', expiry: plusDays(2) })).status, 201);
  assert.equal((await ana.post('/api/items', { name: 'Yogurt', expiry: plusDays(3) })).status, 201); // Ana's window defaults to 3 (ux.md J18)
  const run = await request(app, 'POST', '/dev/api/reminders/run'); // design.md API "Dev and test only", as ac-j16
  assert.equal(run.status, 200);
  const mail = await outboxMessage(app, { kind: 'reminder', to: anaEmail });

  const lines = mail.text.split('\n');
  // ac-j16 keeps asserting the exact line /^Milk, 2 days left$/m, so a date goes on the same line only if it breaks that
  // test; the line directly after the item line is the other natural place. Either passes here.
  for (const [name, days] of [['Milk', 2], ['Yogurt', 3]]) {
    const idx = lines.findIndex((l) => l.startsWith(`${name},`));
    assert.ok(idx >= 0, `item line for ${name} in:\n${mail.text}`);
    const near = `${lines[idx]}\n${lines[idx + 1] ?? ''}`;
    const spellings = dateSpellings(plusDays(days));
    assert.ok(spellings.some((s) => near.includes(s)),
      `reviews.md row 11: expiry date of ${name} (${plusDays(days)}) on its line or the next; looked for ${spellings.join(' | ')} in:\n${near}`);
  }

  // Absolute link to the app: origin of the server + /app, in the body text or as a link (brief of this follow-up, reviews.md row 11).
  const target = `${app.origin}/app`;
  const inText = new RegExp(`${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w/-])`).test(mail.text);
  const inLinks = mail.links.some((l) => l.href === target || l.href === `${target}/`);
  assert.ok(inText || inLinks, `an absolute link ${target} in the text or links of:\n${mail.text}\n${JSON.stringify(mail.links)}`);
});
