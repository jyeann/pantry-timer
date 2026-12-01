// HTTP integration for households, invites, join and members (design.md API "Household, invites, members";
// Rules 39 to 41, 43, 45, 47, 57, 64, 65, 85; ux.md J10, J11, J13.3).
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { startServer } from '../server/main.js';

const NOW = '2026-06-15T16:00:00.000Z';
const DAY = 24 * 60 * 60 * 1000;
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

async function call(app, method, p, { body, user, csrf = true } = {}) {
  const h = { Origin: app.origin };
  if (user) {
    h.Cookie = user.cookie;
    if (csrf && method !== 'GET') h['X-CSRF-Token'] = user.csrf;
  }
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(app.origin + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, headers: res.headers, json };
}

let seq = 0;
async function signUp(app, { displayName = 'Ana', email, invite } = {}) {
  seq += 1;
  const mail = email ?? `user${seq}@test.local`;
  const body = { email: mail, password: 'password1', agreeTerms: true, timeZone: 'America/New_York', displayName };
  if (invite !== undefined) body.invite = invite;
  const r = await call(app, 'POST', '/api/users', { body });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const cookie = r.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
  const me = await call(app, 'GET', '/api/me', { user: { cookie } });
  return { cookie, csrf: me.json.csrfToken, me: me.json, email: mail, id: me.json.user.id, householdId: me.json.household?.id, signup: r.json };
}

async function upgrade(app, user) {
  seq += 1;
  const h = { Origin: app.origin, Cookie: user.cookie, 'X-CSRF-Token': user.csrf, 'Content-Type': 'application/json', 'Idempotency-Key': `key-${seq}-abcdef` };
  const c = await fetch(`${app.origin}/api/billing/checkout`, { method: 'POST', headers: h, body: '{"plan":"household"}' });
  const { sessionId } = await c.json();
  const r = await call(app, 'POST', `/api/billing/checkout/${sessionId}/confirm`, { user });
  assert.equal(r.status, 200);
}

const outbox = async (app) => (await call(app, 'GET', '/dev/api/outbox')).json.messages;
async function inviteToken(app, owner, email) {
  const r = await call(app, 'POST', '/api/household/invites', { user: owner, body: { email } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  const msg = (await outbox(app)).find((m) => m.kind === 'invite' && m.to === email);
  return msg.links[0].href.split('/').pop();
}

/** An upgraded owner (Ana) and a member (Sam) who joined through an emailed invite. */
async function pair(app) {
  const ana = await signUp(app, { displayName: 'Ana' });
  await upgrade(app, ana);
  const samEmail = `sam${(seq += 1)}@test.local`;
  const token = await inviteToken(app, ana, samEmail);
  const sam = await signUp(app, { displayName: 'Sam', email: samEmail, invite: token });
  return { ana, sam };
}

const version = (app, householdId) => app.db.prepare('SELECT version FROM households WHERE id = ?').get(householdId).version;
const audits = (app, action) => app.db.prepare('SELECT * FROM audit_log WHERE action = ?').all(action);

describe('GET /api/household', () => {
  test('a member sees the household, its members in joined order, and no invites or link', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const r = await call(app, 'GET', '/api/household', { user: sam });
    assert.equal(r.status, 200);
    assert.equal(r.json.name, "Ana's household");
    assert.equal(r.json.role, 'member');
    assert.equal(r.json.plan, 'household');
    assert.equal(r.json.memberLimit, 6);
    assert.deepEqual(r.json.members.map((m) => [m.userId, m.label, m.role]), [[ana.id, 'Ana', 'owner'], [sam.id, 'Sam', 'member']]);
    assert.equal(r.json.members[0].email, ana.email);
    assert.equal(r.json.members[0].joinedAt, NOW);
    assert.equal(r.json.invites, undefined);
    assert.equal(r.json.link, undefined);
  });

  test('the owner also sees pending emailed invites and the live link (null before one is made)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    let r = await call(app, 'GET', '/api/household', { user: ana });
    assert.deepEqual(r.json.invites, []);
    assert.equal(r.json.link, null);
    await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'Bo@Test.local' } });
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    r = await call(app, 'GET', '/api/household', { user: ana });
    assert.equal(r.json.invites.length, 1);
    assert.equal(r.json.invites[0].email, 'bo@test.local');
    assert.equal(r.json.invites[0].expiresAt, new Date(Date.parse(NOW) + 7 * DAY).toISOString());
    assert.deepEqual(r.json.link, link.json);
  });

  test('a user without a household gets 403 no_household with the former name', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    await call(app, 'DELETE', `/api/household/members/${sam.id}`, { user: ana });
    const r = await call(app, 'GET', '/api/household', { user: sam });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'no_household');
    assert.equal(r.json.error.message, "You are no longer a member of Ana's household.");
  });

  test('signed out gets 401', async () => {
    const app = await boot();
    assert.equal((await call(app, 'GET', '/api/household')).status, 401);
  });
});

describe('POST /api/household/invites (Rules 57, 65, 90)', () => {
  test('creates a 7-day emailed invite, writes one outbox email and stores only the SHA-256 of its token', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const r = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: ' Sam@Test.Local ' } });
    assert.equal(r.status, 201);
    assert.equal(r.json.invite.email, 'sam@test.local');
    const msgs = (await outbox(app)).filter((m) => m.kind === 'invite');
    assert.equal(msgs.length, 1);
    assert.equal(msgs[0].to, 'sam@test.local');
    const href = msgs[0].links[0].href;
    assert.match(href, /^\/join\/[A-Za-z0-9_-]{43}$/);
    const token = href.split('/').pop();
    const row = app.db.prepare("SELECT * FROM invites WHERE kind = 'email'").get();
    assert.deepEqual(Buffer.from(row.token_hash), createHash('sha256').update(token).digest());
    assert.equal(row.code, null);
    assert.equal(JSON.stringify(row).includes(token), false);
  });

  test('Free gives 403 plan_required, a member gives 403, a bad email gives 400 fields.email', async () => {
    const app = await boot();
    const free = await signUp(app);
    let r = await call(app, 'POST', '/api/household/invites', { user: free, body: { email: 'x@test.local' } });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'plan_required');
    assert.equal(r.json.error.message, 'Inviting members needs the Household plan.');
    const { ana, sam } = await pair(app);
    r = await call(app, 'POST', '/api/household/invites', { user: sam, body: { email: 'x@test.local' } });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'owner_only');
    r = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'nope' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.fields.email.message, 'Enter an email address like name@example.com.');
  });

  test('an existing member email gives 409 already_member with the email', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const r = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: sam.email.toUpperCase() } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'already_member');
    assert.equal(r.json.error.message, `${sam.email} is already in this household.`);
  });

  test('a new invite to the same email replaces the pending one', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'bo@test.local' } });
    await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'bo@test.local' } });
    const r = await call(app, 'GET', '/api/household', { user: ana });
    assert.equal(r.json.invites.length, 1);
  });

  test('a full household (6 members) gives 409 household_full "Household is full."', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    for (let i = 0; i < 5; i += 1) {
      const token = await inviteToken(app, ana, `m${i}-${seq}@test.local`);
      await signUp(app, { displayName: `M${i}`, invite: token });
    }
    const r = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'seventh@test.local' } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'household_full');
    assert.equal(r.json.error.message, 'Household is full.');
    assert.equal((await call(app, 'POST', '/api/household/link', { user: ana })).status, 409);
  });

  test('the 21st emailed invite of a household in one day gives 429; the next day works again', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    for (let i = 0; i < 20; i += 1) {
      const r = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: `r${i}@test.local` } });
      assert.equal(r.status, 201);
    }
    const r = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'r20@test.local' } });
    assert.equal(r.status, 429);
    assert.equal(r.json.error.code, 'rate_limited');
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: DAY } });
    assert.equal((await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'r21@test.local' } })).status, 201);
  });

  test('DELETE cancels a pending invite (audit invite.cancelled); a foreign or unknown id gives the same 404', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const cy = await signUp(app, { displayName: 'Cy' });
    await upgrade(app, cy);
    const mine = await call(app, 'POST', '/api/household/invites', { user: ana, body: { email: 'bo@test.local' } });
    const theirs = await call(app, 'POST', '/api/household/invites', { user: cy, body: { email: 'di@test.local' } });
    const foreign = await call(app, 'DELETE', `/api/household/invites/${theirs.json.invite.id}`, { user: ana });
    const unknown = await call(app, 'DELETE', '/api/household/invites/999999', { user: ana });
    const junk = await call(app, 'DELETE', '/api/household/invites/abc', { user: ana });
    assert.equal(foreign.status, 404);
    assert.deepEqual(foreign.json, unknown.json);
    assert.deepEqual(junk.json, unknown.json);
    const ok = await call(app, 'DELETE', `/api/household/invites/${mine.json.invite.id}`, { user: ana });
    assert.equal(ok.status, 204);
    assert.equal((await call(app, 'GET', '/api/household', { user: ana })).json.invites.length, 0);
    assert.equal(audits(app, 'invite.cancelled').length, 1);
    assert.equal((await call(app, 'DELETE', `/api/household/invites/${mine.json.invite.id}`, { user: ana })).status, 404);
  });
});

describe('POST /api/household/link (Rule 65)', () => {
  test('makes a ABCD-1234 code valid 7 days; a new link replaces the old one (audit invite.link_rotated)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const first = await call(app, 'POST', '/api/household/link', { user: ana });
    assert.equal(first.status, 201);
    assert.match(first.json.code, /^[A-HJ-NP-Z]{4}-[0-9]{4}$/);
    assert.equal(first.json.path, `/join/${first.json.code}`);
    assert.equal(first.json.expiresAt, new Date(Date.parse(NOW) + 7 * DAY).toISOString());
    const second = await call(app, 'POST', '/api/household/link', { user: ana });
    assert.notEqual(second.json.code, first.json.code);
    assert.equal((await call(app, 'GET', `/api/invites/${first.json.code}`)).status, 410);
    assert.equal((await call(app, 'GET', `/api/invites/${second.json.code}`)).status, 200);
    assert.equal(audits(app, 'invite.link_rotated').length, 1);
  });

  test('Free gives 403 plan_required', async () => {
    const app = await boot();
    const ana = await signUp(app);
    const r = await call(app, 'POST', '/api/household/link', { user: ana });
    assert.equal(r.status, 403);
    assert.equal(r.json.error.code, 'plan_required');
  });
});

describe('GET /api/invites/:code (Rules 57, 59)', () => {
  test('a live link or token reveals only the household name and owner label', async () => {
    const app = await boot();
    const ana = await signUp(app, { displayName: 'Ana' });
    await upgrade(app, ana);
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    const r = await call(app, 'GET', `/api/invites/${link.json.code}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { householdName: "Ana's household", ownerLabel: 'Ana' });
    const token = await inviteToken(app, ana, 'bo@test.local');
    assert.deepEqual((await call(app, 'GET', `/api/invites/${token}`)).json, { householdName: "Ana's household", ownerLabel: 'Ana' });
  });

  test('expired, used and cancelled invites give 410 invite_invalid with the owner; unknown codes give 404', async () => {
    const app = await boot();
    const ana = await signUp(app, { displayName: 'Ana' });
    await upgrade(app, ana);
    const used = await inviteToken(app, ana, 'used@test.local');
    await signUp(app, { invite: used, email: 'used@test.local' });
    let r = await call(app, 'GET', `/api/invites/${used}`);
    assert.equal(r.status, 410);
    assert.equal(r.json.error.code, 'invite_invalid');
    assert.equal(r.json.error.params.ownerLabel, 'Ana');
    assert.equal(r.json.error.message, 'This invite is no longer valid. Ask Ana for a new one.');
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 7 * DAY } });
    assert.equal((await call(app, 'GET', `/api/invites/${link.json.code}`)).status, 410);
    for (const unknown of ['ZZZZ-9999', 'x'.repeat(43), 'nonsense', 'abcd-1234']) {
      r = await call(app, 'GET', `/api/invites/${unknown}`);
      assert.equal(r.status, 404, unknown);
      assert.equal(r.json.error.code, 'invite_invalid');
      assert.equal(r.json.error.params, undefined);
    }
  });

  test('a full household gives 409 household_full naming the household', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    for (let i = 0; i < 5; i += 1) await signUp(app, { invite: link.json.code });
    const r = await call(app, 'GET', `/api/invites/${link.json.code}`);
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'household_full');
    assert.equal(r.json.error.message, "Ana's household already has 6 members, the most the Household plan allows.");
  });

  test('the 61st lookup from one IP in a minute gives 429', async () => {
    const app = await boot();
    for (let i = 0; i < 60; i += 1) assert.equal((await call(app, 'GET', '/api/invites/ZZZZ-9999')).status, 404);
    const r = await call(app, 'GET', '/api/invites/ZZZZ-9999');
    assert.equal(r.status, 429);
    assert.equal(r.json.error.code, 'rate_limited');
    await call(app, 'POST', '/__test/clock', { body: { advanceMs: 60_000 } });
    assert.equal((await call(app, 'GET', '/api/invites/ZZZZ-9999')).status, 404);
  });

  test('the plan end cancels the link (Rule 65)', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    await call(app, 'POST', '/api/billing/cancel', { user: ana });
    await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana });
    assert.equal((await call(app, 'GET', `/api/invites/${link.json.code}`)).status, 410);
  });
});

describe('sign-up with an invite (Rule 64)', () => {
  test('joins the inviting household as member instead of creating one, and the token is single use', async () => {
    const app = await boot();
    const ana = await signUp(app);
    await upgrade(app, ana);
    const before = version(app, ana.householdId);
    const token = await inviteToken(app, ana, 'sam@test.local');
    const sam = await signUp(app, { displayName: 'Sam', email: 'sam@test.local', invite: token });
    assert.equal(sam.me.household.id, ana.householdId);
    assert.equal(sam.me.household.role, 'member');
    assert.equal(sam.signup.joined, true);
    assert.ok(version(app, ana.householdId) > before);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM households').get().n, 1);
    const again = await signUp(app, { invite: token });
    assert.notEqual(again.householdId, ana.householdId);
    assert.equal(again.signup.joined, false);
    assert.deepEqual(again.signup.inviteInvalid, { ownerLabel: 'Ana' });
  });

  test('an unknown invite still creates the account with its own household', async () => {
    const app = await boot();
    const u = await signUp(app, { invite: 'ZZZZ-9999' });
    assert.equal(u.me.household.role, 'owner');
    assert.equal(u.signup.joined, false);
    assert.deepEqual(u.signup.inviteInvalid, {});
  });
});

describe('POST /api/join (Rules 47, 64)', () => {
  test('a user without a household joins by link code', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    await call(app, 'POST', '/api/household/leave', { user: sam, body: { confirmName: "Ana's household" } });
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    const r = await call(app, 'POST', '/api/join', { user: sam, body: { code: link.json.code } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { householdName: "Ana's household" });
    const me = await call(app, 'GET', '/api/me', { user: sam });
    assert.equal(me.json.household.id, ana.householdId);
    assert.equal(me.json.formerHousehold, null);
  });

  test('a member of another household must type the target name; then both versions go up and A keeps its items', async () => {
    const app = await boot();
    const ana = await signUp(app, { displayName: 'Ana' });
    await upgrade(app, ana);
    const cy = await signUp(app, { displayName: 'Cy' });
    const cyBo = await inviteToken(app, ana, 'x@test.local');
    // Cy is the owner of her own one-person household (with an item), so joining orphans it (Rule 47).
    await call(app, 'POST', '/api/items', { user: cy, body: { name: 'Jam', expiry: '2026-06-20' } });
    let r = await call(app, 'POST', '/api/join', { user: cy, body: { code: cyBo } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'already_in_household');
    assert.deepEqual(r.json.error.params, { current: "Cy's household", target: "Ana's household" });
    assert.equal(r.json.error.message, "You are already in Cy's household. Joining Ana's household means leaving Cy's household. Your items stay in Cy's household.");
    r = await call(app, 'POST', '/api/join', { user: cy, body: { code: cyBo, confirmName: 'Ana' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'confirm_mismatch');
    assert.equal(r.json.error.message, "The name you typed does not match Ana's household.");
    const va = version(app, ana.householdId);
    const vc = version(app, cy.householdId);
    r = await call(app, 'POST', '/api/join', { user: cy, body: { code: cyBo, confirmName: "Ana's household" } });
    assert.equal(r.status, 200);
    assert.ok(version(app, ana.householdId) > va);
    assert.ok(version(app, cy.householdId) > vc);
    const old = app.db.prepare('SELECT orphaned_at FROM households WHERE id = ?').get(cy.householdId);
    assert.equal(old.orphaned_at, NOW);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM items WHERE household_id = ?').get(cy.householdId).n, 1);
    assert.equal(audits(app, 'household.orphaned').length, 1);
  });

  test('an owner with other members gets 409 owner_must_transfer', async () => {
    const app = await boot();
    const { ana } = await pair(app);
    const cy = await signUp(app, { displayName: 'Cy' });
    await upgrade(app, cy);
    const link = await call(app, 'POST', '/api/household/link', { user: cy });
    const r = await call(app, 'POST', '/api/join', { user: ana, body: { code: link.json.code, confirmName: "Cy's household" } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'owner_must_transfer');
  });

  test('orphaning a paying household moves its subscription to cancel at period end (Rules 47, 85)', async () => {
    const app = await boot();
    const ana = await signUp(app, { displayName: 'Ana' });
    await upgrade(app, ana);
    const cy = await signUp(app, { displayName: 'Cy' });
    await upgrade(app, cy);
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    const r = await call(app, 'POST', '/api/join', { user: cy, body: { code: link.json.code, confirmName: "Ana's household" } });
    assert.equal(r.status, 200);
    const sub = app.db.prepare('SELECT cancel_at_period_end FROM subscriptions WHERE household_id = ?').get(cy.householdId);
    assert.equal(sub.cancel_at_period_end, 1);
  });

  test('invalid, unknown and full invites; joining your own household changes nothing', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const link = await call(app, 'POST', '/api/household/link', { user: ana });
    let r = await call(app, 'POST', '/api/join', { user: sam, body: { code: link.json.code } });
    assert.equal(r.status, 200);
    assert.equal((await call(app, 'GET', '/api/me', { user: sam })).json.household.role, 'member');
    r = await call(app, 'POST', '/api/join', { user: sam, body: { code: 'ZZZZ-9999' } });
    assert.equal(r.status, 404);
    assert.equal(r.json.error.code, 'invite_invalid');
    r = await call(app, 'POST', '/api/join', { user: sam, body: {} });
    assert.equal(r.status, 404);
    for (let i = 0; i < 4; i += 1) await signUp(app, { invite: link.json.code });
    const late = await signUp(app, { displayName: 'Late' });
    r = await call(app, 'POST', '/api/join', { user: late, body: { code: link.json.code, confirmName: "Ana's household" } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'household_full');
  });

  test('needs a session and the CSRF token', async () => {
    const app = await boot();
    const u = await signUp(app);
    assert.equal((await call(app, 'POST', '/api/join', { body: { code: 'ZZZZ-9999' } })).status, 401);
    assert.equal((await call(app, 'POST', '/api/join', { user: u, csrf: false, body: { code: 'ZZZZ-9999' } })).status, 403);
  });
});

describe('members: remove, make owner, leave (Rules 40, 41, 45; ux.md J11)', () => {
  test('the owner removes a member: membership gone, former name kept, audit and version', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const v = version(app, ana.householdId);
    const r = await call(app, 'DELETE', `/api/household/members/${sam.id}`, { user: ana });
    assert.equal(r.status, 204);
    assert.ok(version(app, ana.householdId) > v);
    assert.equal(audits(app, 'member.removed').length, 1);
    const me = await call(app, 'GET', '/api/me', { user: sam });
    assert.equal(me.json.household, null);
    assert.deepEqual(me.json.formerHousehold, { name: "Ana's household", reason: 'removed' });
    const items = await call(app, 'GET', '/api/items', { user: sam });
    assert.equal(items.status, 403);
    assert.equal(items.json.error.params.name, "Ana's household");
  });

  test('self, foreign and unknown ids all give the same 404; a member cannot remove', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const cy = await signUp(app);
    const self = await call(app, 'DELETE', `/api/household/members/${ana.id}`, { user: ana });
    const foreign = await call(app, 'DELETE', `/api/household/members/${cy.id}`, { user: ana });
    const unknown = await call(app, 'DELETE', '/api/household/members/99999', { user: ana });
    const owner = await call(app, 'POST', `/api/household/members/${cy.id}/owner`, { user: ana });
    for (const r of [self, foreign, owner]) {
      assert.equal(r.status, 404);
      assert.deepEqual(r.json, unknown.json);
    }
    const byMember = await call(app, 'DELETE', `/api/household/members/${ana.id}`, { user: sam });
    assert.equal(byMember.status, 403);
    assert.equal(byMember.json.error.code, 'owner_only');
  });

  test('make owner swaps the roles in one step; the plan stays with the household', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const r = await call(app, 'POST', `/api/household/members/${sam.id}/owner`, { user: ana });
    assert.equal(r.status, 204);
    const h = await call(app, 'GET', '/api/household', { user: ana });
    assert.equal(h.json.role, 'member');
    assert.deepEqual(h.json.members.map((m) => m.role), ['member', 'owner']);
    assert.equal(h.json.plan, 'household');
    assert.equal(audits(app, 'ownership.transferred').length, 1);
    assert.equal((await call(app, 'DELETE', `/api/household/members/${sam.id}`, { user: ana })).status, 403);
  });

  test('leave needs the exact name; the owner with members and the only member cannot leave', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    let r = await call(app, 'POST', '/api/household/leave', { user: sam, body: { confirmName: 'Ana' } });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.code, 'confirm_mismatch');
    assert.equal(r.json.error.params.household, "Ana's household");
    r = await call(app, 'POST', '/api/household/leave', { user: ana, body: { confirmName: "Ana's household" } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'owner_must_transfer');
    r = await call(app, 'POST', '/api/household/leave', { user: sam, body: { confirmName: "Ana's household" } });
    assert.equal(r.status, 204);
    assert.deepEqual((await call(app, 'GET', '/api/me', { user: sam })).json.formerHousehold, { name: "Ana's household", reason: 'left' });
    assert.equal(audits(app, 'member.left').length, 1);
    r = await call(app, 'POST', '/api/household/leave', { user: ana, body: { confirmName: "Ana's household" } });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'only_member');
    assert.equal(r.json.error.message, 'Delete account to remove this household.');
  });

  test('POST /api/households starts a new household for a user without one, once', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    let r = await call(app, 'POST', '/api/households', { user: sam });
    assert.equal(r.status, 409);
    assert.equal(r.json.error.code, 'already_in_household');
    await call(app, 'DELETE', `/api/household/members/${sam.id}`, { user: ana });
    r = await call(app, 'POST', '/api/households', { user: sam });
    assert.equal(r.status, 201);
    assert.equal(r.json.household.name, "Sam's household");
    const me = await call(app, 'GET', '/api/me', { user: sam });
    assert.equal(me.json.household.role, 'owner');
    assert.equal(me.json.formerHousehold, null);
  });

  test('extra members are read-only after a downgrade (Rule 68, ux.md J15.4)', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    await call(app, 'POST', '/api/billing/cancel', { user: ana });
    await call(app, 'POST', '/dev/api/clock/advance-to-plan-end', { user: ana });
    // The 30-day jump ends Sam's session (Rule 63 refreshes only the caller's), so Sam signs in again.
    const s = await call(app, 'POST', '/api/session', { body: { email: sam.email, password: 'password1', timeZone: 'UTC' } });
    sam.cookie = s.headers.getSetCookie().find((x) => x.startsWith('pt_session=')).split(';')[0];
    sam.csrf = (await call(app, 'GET', '/api/me', { user: sam })).json.csrfToken;
    const h = await call(app, 'GET', '/api/household', { user: sam });
    assert.equal(h.json.plan, 'free');
    assert.equal(h.json.members.length, 2);
    const add = await call(app, 'POST', '/api/items', { user: sam, body: { name: 'Tea', expiry: '2026-07-20' } });
    assert.equal(add.status, 403);
    assert.equal(add.json.error.code, 'read_only');
  });
});

describe('pages (Rule 62)', () => {
  test('/settings/household, /no-household and /join/:code are served; membership redirects apply', async () => {
    const app = await boot();
    const { ana, sam } = await pair(app);
    const page = (p, user) => fetch(app.origin + p, { headers: user ? { Cookie: user.cookie } : {}, redirect: 'manual' });
    assert.equal((await page('/settings/household', ana)).status, 200);
    assert.equal((await page('/join/ABCD-1234')).status, 200);
    assert.equal((await page('/no-household', ana)).status, 200);
    await call(app, 'DELETE', `/api/household/members/${sam.id}`, { user: ana });
    const r = await page('/settings/household', sam);
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/no-household');
  });
});
