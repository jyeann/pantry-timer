// HTTP integration for items (design.md API "Items", Data model items, Rules 41 to 45, 62, 67, 68, 72).
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/main.js';

const NOW = '2026-06-15T16:00:00.000Z';
const dirs = [];
const servers = [];

async function boot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
  dirs.push(dir);
  const app = await startServer({
    env: 'test', port: 0, dbPath: path.join(dir, 'db.sqlite'), outboxPath: path.join(dir, 'outbox.jsonl'),
    now: NOW, scheduler: false, webhookSecret: 'w'.repeat(40), log: () => {},
  });
  servers.push(app);
  return app;
}

after(async () => {
  for (const s of servers) await s.close();
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});

async function call(app, method, p, { body, user, headers = {}, csrf = true } = {}) {
  const h = { Origin: app.origin, ...headers };
  if (user) {
    h.Cookie = user.cookie;
    if (csrf && method !== 'GET') h['X-CSRF-Token'] = user.csrf;
  }
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, json, text };
}

let seq = 0;
async function signUp(app, { displayName = 'Ana', email } = {}) {
  seq += 1;
  const addr = email ?? `user${seq}@test.local`;
  const r = await call(app, 'POST', '/api/users', { body: { email: addr, password: 'password1', agreeTerms: true, timeZone: 'America/New_York', displayName } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const c = r.headers.getSetCookie().find((x) => x.startsWith('pt_session='));
  const cookie = c.split(';')[0];
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken, me: me.json, email: addr };
}

describe('items API', () => {
  let app;
  let ana;
  let cy;
  before(async () => {
    app = await boot();
    ana = await signUp(app, { displayName: 'Ana' });
    cy = await signUp(app, { displayName: '' });
  });

  test('GET /api/items starts empty with the version, household info and an ETag; If-None-Match gives 304 (Rule 43)', async () => {
    const r = await call(app, 'GET', '/api/items', { user: ana });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.items, []);
    assert.equal(typeof r.json.version, 'number');
    assert.deepEqual(r.json.household, { name: "Ana's household", plan: 'free', role: 'owner', readOnly: false, itemCount: 0, itemLimit: 30 });
    const etag = r.headers.get('etag');
    assert.equal(etag, `W/"${ana.me.household.id}.${r.json.version}.owner.free"`);
    const again = await call(app, 'GET', '/api/items', { user: ana, headers: { 'If-None-Match': etag } });
    assert.equal(again.status, 304);
    assert.equal(again.text, '');
    assert.equal(again.headers.get('etag'), etag);
  });

  test('GET /api/items without a session is 401 session_ended', async () => {
    const r = await call(app, 'GET', '/api/items');
    assert.equal(r.status, 401);
    assert.equal(r.json.error.code, 'session_ended');
  });

  test('POST /api/items normalises the name with the base rules, returns 201 with the item, version and count, and bumps the version', async () => {
    const before = await call(app, 'GET', '/api/items', { user: ana });
    const r = await call(app, 'POST', '/api/items', { user: ana, body: { name: '  Milk\u0007  ', expiry: '2026-06-18' } });
    assert.equal(r.status, 201);
    assert.equal(r.json.item.name, 'Milk');
    assert.equal(r.json.item.expiry, '2026-06-18');
    assert.equal(r.json.item.addedBy, 'Ana');
    assert.ok(Number.isInteger(r.json.item.id));
    assert.equal(r.json.itemCount, before.json.household.itemCount + 1);
    assert.equal(r.json.version, before.json.version + 1);
    const stale = await call(app, 'GET', '/api/items', { user: ana, headers: { 'If-None-Match': before.headers.get('etag') } });
    assert.equal(stale.status, 200);
  });

  test('POST caps names at 100 code points and keeps markup as text', async () => {
    const long = '\u{1F96B}'.repeat(120);
    const r = await call(app, 'POST', '/api/items', { user: ana, body: { name: long, expiry: '2026-06-20' } });
    assert.equal(r.status, 201);
    assert.equal(Array.from(r.json.item.name).length, 100);
    const m = await call(app, 'POST', '/api/items', { user: ana, body: { name: '<b>x</b>', expiry: '2026-06-20' } });
    assert.equal(m.json.item.name, '<b>x</b>');
  });

  test('POST with an empty name and a bad date gives 400 with both field messages (design.md API Items)', async () => {
    const r = await call(app, 'POST', '/api/items', { user: ana, body: { name: '   ', expiry: '2026-02-30' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.fields.name.message, 'Enter a name for the item.');
    assert.equal(r.json.error.fields.expiry.message, 'Choose an expiry date.');
    const onlyDate = await call(app, 'POST', '/api/items', { user: ana, body: { name: 'Ok' } });
    assert.equal(onlyDate.status, 400);
    assert.deepEqual(Object.keys(onlyDate.json.error.fields), ['expiry']);
  });

  test('POST without the CSRF token is 403 csrf_failed and adds nothing (Rule 55)', async () => {
    const r = await call(app, 'POST', '/api/items', { user: ana, csrf: false, body: { name: 'X', expiry: '2026-06-20' } });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'csrf_failed');
  });

  test('the list is sorted by expiry then id and names the adder; an empty display name falls back to the email (Rules 6, 44)', async () => {
    await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Late', expiry: '2026-07-01' } });
    await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Early', expiry: '2026-06-16' } });
    await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Tie', expiry: '2026-07-01' } });
    const r = await call(app, 'GET', '/api/items', { user: cy });
    assert.deepEqual(r.json.items.map((i) => i.name), ['Early', 'Late', 'Tie']);
    assert.equal(r.json.items[0].addedBy, cy.email);
    assert.deepEqual(Object.keys(r.json.items[0]).sort(), ['addedBy', 'expiry', 'id', 'name']);
  });

  test('an item whose adder is gone shows addedBy null (Rule 44, A4)', async () => {
    const r = await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Orphan', expiry: '2026-06-30' } });
    app.db.prepare('UPDATE items SET added_by_user_id = NULL WHERE id = ?').run(r.json.item.id);
    const got = await call(app, 'GET', `/api/items/${r.json.item.id}`, { user: cy });
    assert.equal(got.status, 200);
    assert.equal(got.json.item.addedBy, null);
  });

  test('PATCH updates name and expiry with the base rules and bumps the version; last write wins (Rule 74)', async () => {
    const created = await call(app, 'POST', '/api/items', { user: ana, body: { name: 'Rice', expiry: '2026-06-25' } });
    const id = created.json.item.id;
    const r = await call(app, 'PATCH', `/api/items/${id}`, { user: ana, body: { name: ' Brown rice ', expiry: '2026-06-16' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.item, { id, name: 'Brown rice', expiry: '2026-06-16', addedBy: 'Ana' });
    assert.equal(r.json.version, created.json.version + 1);
    const bad = await call(app, 'PATCH', `/api/items/${id}`, { user: ana, body: { name: '', expiry: '2026-06-16' } });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.fields.name.message, 'Enter a name for the item.');
  });

  test('DELETE soft-deletes (204), writes item.deleted audit, a repeat DELETE is 204, PATCH then gives 410, GET gives 404 (Rules 42, 45)', async () => {
    const created = await call(app, 'POST', '/api/items', { user: ana, body: { name: 'Bread', expiry: '2026-06-16' } });
    const id = created.json.item.id;
    const del = await call(app, 'DELETE', `/api/items/${id}`, { user: ana });
    assert.equal(del.status, 204);
    const row = app.db.prepare('SELECT deleted_at, deleted_by_user_id FROM items WHERE id = ?').get(id);
    assert.equal(row.deleted_at, NOW);
    assert.equal(row.deleted_by_user_id, ana.me.user.id);
    const audit = app.db.prepare("SELECT target_id, detail FROM audit_log WHERE action = 'item.deleted' AND target_id = ?").get(id);
    assert.ok(audit);
    assert.doesNotMatch(String(audit.detail), /Bread/);
    assert.equal((await call(app, 'DELETE', `/api/items/${id}`, { user: ana })).status, 204);
    const patch = await call(app, 'PATCH', `/api/items/${id}`, { user: ana, body: { name: 'B', expiry: '2026-06-16' } });
    assert.equal(patch.status, 410);
    assert.equal(patch.json.error.code, 'item_removed');
    assert.equal(patch.json.error.message, 'This item was removed by another member. Your changes were not saved.');
    assert.equal((await call(app, 'GET', `/api/items/${id}`, { user: ana })).status, 404);
    const list = await call(app, 'GET', '/api/items', { user: ana });
    assert.ok(!list.json.items.some((i) => i.id === id));
  });

  test('a foreign id, an unknown id and a malformed id give the same 404 body on GET, PATCH and DELETE (Rule 41, SC12)', async () => {
    const secret = await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Secret', expiry: '2026-06-19' } });
    const id = secret.json.item.id;
    const bodies = [];
    for (const target of [id, id + 100000, 'abc', '0', '1e3']) {
      for (const [method, body] of [['GET'], ['PATCH', { name: 'Mine', expiry: '2026-06-20' }], ['DELETE']]) {
        const r = await call(app, method, `/api/items/${target}`, { user: ana, body });
        assert.equal(r.status, 404, `${method} ${target}`);
        bodies.push(r.text);
      }
    }
    assert.equal(new Set(bodies).size, 1);
    assert.doesNotMatch(bodies[0], /Secret/);
    const mine = await call(app, 'GET', `/api/items/${id}`, { user: cy });
    assert.equal(mine.json.item.name, 'Secret');
  });

  test('the Free plan refuses the 31st item with 403 limit_items, but an empty name at the limit gets the name error first (Rule 67)', async () => {
    const full = await signUp(app, { displayName: 'Full' });
    const seeded = await call(app, 'POST', '/__test/seed-items', { body: { email: full.email, count: 30, expiry: '2026-06-30' } });
    assert.equal(seeded.status, 201);
    const r = await call(app, 'POST', '/api/items', { user: full, body: { name: 'Extra', expiry: '2026-06-20' } });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'limit_items');
    const empty = await call(app, 'POST', '/api/items', { user: full, body: { name: '', expiry: '2026-06-20' } });
    assert.equal(empty.status, 400);
    const list = await call(app, 'GET', '/api/items', { user: full });
    assert.equal(list.json.household.itemCount, 30);
    // Removing one makes room again (soft-deleted rows are not counted, Rule 42).
    assert.equal((await call(app, 'DELETE', `/api/items/${seeded.json.ids[0]}`, { user: full })).status, 204);
    assert.equal((await call(app, 'POST', '/api/items', { user: full, body: { name: 'Fits', expiry: '2026-06-20' } })).status, 201);
  });

  test('a member of a Free household with two members is read-only: 403 read_only on POST, PATCH and DELETE (Rule 68)', async () => {
    const owner = await signUp(app, { displayName: 'Own' });
    const member = await signUp(app, { displayName: 'Mem' });
    const item = await call(app, 'POST', '/api/items', { user: owner, body: { name: 'Shared', expiry: '2026-06-20' } });
    // Move the member into the owner's household directly (invites arrive in a later ticket).
    app.db.prepare('UPDATE memberships SET household_id = ?, role = ? WHERE user_id = ?').run(owner.me.household.id, 'member', member.me.user.id);
    const list = await call(app, 'GET', '/api/items', { user: member });
    assert.equal(list.json.household.readOnly, true);
    assert.equal(list.json.household.role, 'member');
    assert.equal(list.headers.get('etag'), `W/"${owner.me.household.id}.${list.json.version}.member.free"`);
    for (const [method, p, body] of [['POST', '/api/items', { name: 'No', expiry: '2026-06-20' }], ['PATCH', `/api/items/${item.json.item.id}`, { name: 'No', expiry: '2026-06-20' }], ['DELETE', `/api/items/${item.json.item.id}`]]) {
      const r = await call(app, method, p, { user: member, body });
      assert.equal(r.status, 403, method);
      assert.equal(r.json.error.code, 'read_only');
    }
  });

  test('a user without a household gets 403 no_household with the former household name (Rule 76)', async () => {
    const gone = await signUp(app, { displayName: 'Gone' });
    app.db.prepare("UPDATE users SET former_household_name = 'Old home', former_reason = 'removed' WHERE id = ?").run(gone.me.user.id);
    app.db.prepare('DELETE FROM memberships WHERE user_id = ?').run(gone.me.user.id);
    const r = await call(app, 'GET', '/api/items', { user: gone });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'no_household');
    assert.deepEqual(r.json.error.params, { name: 'Old home' });
    assert.equal(r.json.error.message, 'You are no longer a member of Old home.');
    assert.equal((await call(app, 'POST', '/api/items', { user: gone, body: { name: 'X', expiry: '2026-06-20' } })).status, 403);
  });

  test('/app/items/:id redirects 303 to /app for an own item and serves the 404 not-found shell otherwise (Rule 62, J12)', async () => {
    const own = await call(app, 'POST', '/api/items', { user: ana, body: { name: 'Mine', expiry: '2026-06-20' } });
    const secret = await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Hidden', expiry: '2026-06-20' } });
    const ok = await call(app, 'GET', `/app/items/${own.json.item.id}`, { user: ana });
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.get('location'), '/app');
    for (const target of [secret.json.item.id, 999999, 'zzz']) {
      const r = await call(app, 'GET', `/app/items/${target}`, { user: ana });
      assert.equal(r.status, 404, String(target));
      assert.match(r.headers.get('content-type'), /text\/html/);
      assert.match(r.text, /Not found\. This item does not exist or is not in your household\./);
      assert.match(r.text, /<a href="\/app">Back to your list<\/a>/);
      assert.doesNotMatch(r.text, /Hidden/);
    }
  });
});

// ---------- pages.js: /app/items/:id (Rule 62) ----------
import { resolvePage } from '../server/http/pages.js';

test('resolvePage sends an own live item to /app and anything else to the app-item 404 shell (Rule 62)', () => {
  const session = { householdId: 1 };
  const hasPage = (n) => n === 'app-item';
  assert.deepEqual(resolvePage('/app/items/7', { session, hasPage, itemIsLive: (id) => id === '7' }), { redirect: '/app', route: '/app/items/:id', status: 303 });
  assert.deepEqual(resolvePage('/app/items/8', { session, hasPage, itemIsLive: () => false }), { page: 'app-item', route: '/app/items/:id', status: 404 });
  assert.deepEqual(resolvePage('/app/items/8', { session, hasPage }), { page: 'app-item', route: '/app/items/:id', status: 404 });
  assert.equal(resolvePage('/app/items/8', { session: { householdId: null }, hasPage, itemIsLive: () => true }).redirect, '/no-household');
});
