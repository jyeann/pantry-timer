// ux.md AC-J19 Export CSV and JSON (SC19); design.md Rules 91 and 92.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  startApp, newPage, expect, TEST_OPTS, TODAY, plusDays, apiSignup, upgrade, useSession,
} from './helpers.js';

let app;
before(async () => { app = await startApp(); });
after(() => app?.close());

async function addItem(client, name, n) {
  const res = await client.post('/api/items', { name, expiry: plusDays(n) });
  assert.equal(res.status, 201, `add ${name}: ${JSON.stringify(res.body)}`);
}

/** Click a download button on /settings/account; returns {filename, text}. */
async function download(page, buttonName) {
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: buttonName, exact: true }).click(),
  ]);
  const file = await dl.path();
  return { filename: dl.suggestedFilename(), text: fs.readFileSync(file, 'utf8') };
}

async function exportPage(client) {
  const t = await newPage(app);
  await useSession(t, client);
  await t.page.goto('/settings/account');
  await expect(t.page.getByRole('heading', { name: 'Export your household list' })).toBeVisible(); // ux.md J19
  return t;
}

const CSV_HEADER = 'name,expiry_date,added_by'; // ux.md AC-J19.2

test('on Household the CSV has the header, the plain row and a formula-guarded cell; the JSON has 2 objects', TEST_OPTS, async () => {
  // 1. Items: Milk +3 and =cmd +4.
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  await upgrade(ana);
  await addItem(ana, 'Milk', 3);
  await addItem(ana, '=cmd', 4);
  const t = await exportPage(ana);

  // 2. Download CSV.
  const csv = await download(t.page, 'Download CSV');
  // File name pantry-timer-<household>-<YYYY-MM-DD>.csv (ux.md J19); slug of "Ana's household" per design.md Rule 92.
  assert.equal(csv.filename, `pantry-timer-ana-s-household-${TODAY}.csv`);
  assert.ok(!csv.text.startsWith('﻿'), 'no BOM (design.md Rule 91)');
  const lines = csv.text.split('\r\n'); // CRLF (design.md Rule 91)
  assert.equal(lines[0], CSV_HEADER);
  assert.equal(lines[1], 'Milk,2026-06-18,Ana'); // ux.md AC-J19.2
  assert.equal(lines[2], "'=cmd,2026-06-19,Ana"); // ux.md AC-J19.2 value '=cmd; +4 = 2026-06-19
  assert.ok(!/^=/m.test(csv.text), 'no line starts with a bare =');

  // 3. Download JSON. Expect 2 objects.
  const json = await download(t.page, 'Download JSON');
  assert.equal(json.filename, `pantry-timer-ana-s-household-${TODAY}.json`);
  const data = JSON.parse(json.text);
  assert.ok(Array.isArray(data));
  assert.equal(data.length, 2);
  assert.deepEqual(data, [ // ux.md J19 keys; design.md Rule 92 "no formula prefix" in JSON
    { name: 'Milk', expiry_date: '2026-06-18', added_by: 'Ana' },
    { name: '=cmd', expiry_date: '2026-06-19', added_by: 'Ana' },
  ]);
  await t.close();
});

test('every cell starting with = + - or @ is prefixed with an apostrophe in the CSV', TEST_OPTS, async () => {
  // ux.md J19 "any cell starting with = + - or @ is prefixed with '".
  const bo = await apiSignup(app, { email: 'bo@test.local', displayName: '@Bo' });
  await upgrade(bo);
  await addItem(bo, '+SUM(A1)', 1);
  await addItem(bo, '-2+3', 2);
  await addItem(bo, '@cmd', 3);
  await addItem(bo, '=HYPERLINK("x","y")', 4);
  const t = await exportPage(bo);
  const csv = await download(t.page, 'Download CSV');
  const lines = csv.text.split('\r\n');
  assert.equal(lines[0], CSV_HEADER);
  // Display name "@Bo" is guarded too; a cell with " is quoted with "" doubled (design.md Rule 91).
  assert.equal(lines[1], "'+SUM(A1),2026-06-16,'@Bo");
  assert.equal(lines[2], "'-2+3,2026-06-17,'@Bo");
  assert.equal(lines[3], "'@cmd,2026-06-18,'@Bo");
  assert.equal(lines[4], `"'=HYPERLINK(""x"",""y"")",2026-06-19,'@Bo`);
  await t.close();
});

test('on Free both downloads work', TEST_OPTS, async () => {
  // 4. On Free, both downloads work (ux.md AC-J19.4).
  const cy = await apiSignup(app, { email: 'cy@test.local', displayName: 'Cy' });
  await addItem(cy, 'Milk', 3);
  const t = await exportPage(cy);
  const csv = await download(t.page, 'Download CSV');
  assert.equal(csv.text.split('\r\n')[0], CSV_HEADER);
  assert.equal(csv.text.split('\r\n')[1], 'Milk,2026-06-18,Cy');
  const json = await download(t.page, 'Download JSON');
  assert.deepEqual(JSON.parse(json.text), [{ name: 'Milk', expiry_date: '2026-06-18', added_by: 'Cy' }]);
  await t.close();
});
