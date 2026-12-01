// design.md Data model, Rules 36, 95 and Failure modes: open, pragmas, one-transaction migrations.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../server/db.js';
import { MIGRATIONS, migrate } from '../server/migrations.js';

const T0 = '2026-06-15T16:00:00.000Z';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const TABLES = ['audit_log', 'billing_events', 'checkout_sessions', 'households', 'import_batches', 'invites', 'items',
  'memberships', 'reminder_sends', 'schema_migrations', 'sessions', 'subscriptions', 'tokens', 'users'];

function tables(db) {
  return db.prepare("SELECT name, sql FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
}

function insertUser(db, email = 'a@test.local') {
  return db.prepare('INSERT INTO users (email, password_hash, created_at, password_changed_at) VALUES (?, ?, ?, ?)')
    .run(email, 'h', T0, T0).lastInsertRowid;
}

function insertHousehold(db, name = 'Home') {
  return db.prepare('INSERT INTO households (name, created_at) VALUES (?, ?)').run(name, T0).lastInsertRowid;
}

test('creates every table of the data model, each STRICT', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const rows = tables(db);
  assert.deepEqual(rows.map((r) => r.name), TABLES);
  for (const r of rows) assert.match(r.sql, /\)\s*STRICT\s*$/i, `${r.name} is STRICT`);
  db.close();
});

test('turns foreign keys on and records the migration version with its time', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  const applied = db.prepare('SELECT version, applied_at FROM schema_migrations ORDER BY version').all();
  assert.deepEqual(applied.map((r) => ({ ...r })), MIGRATIONS.map((m) => ({ version: m.version, applied_at: T0 })));
  db.close();
});

test('a file database uses WAL and a busy timeout, creates its folder, and migrates only once', () => {
  const file = path.join(dir, 'nested', 'pantry-timer.db');
  const db = openDatabase(file, { nowIso: () => T0 });
  assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
  assert.equal(db.prepare('PRAGMA busy_timeout').get().timeout, 5000);
  db.close();
  const again = openDatabase(file, { nowIso: () => '2027-01-01T00:00:00.000Z' });
  const applied = again.prepare('SELECT applied_at FROM schema_migrations').all();
  assert.deepEqual(applied.map((r) => r.applied_at), MIGRATIONS.map(() => T0));
  again.close();
});

test('a failing migration leaves nothing behind (one transaction)', () => {
  const db = new DatabaseSync(':memory:');
  const broken = [{ version: 1, sql: 'CREATE TABLE a (x INTEGER) STRICT; CREATE TABLE a (y INTEGER) STRICT;' }];
  assert.throws(() => migrate(db, T0, broken));
  const names = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map((r) => r.name);
  assert.deepEqual(names, []);
  db.close();
});

test('migrations are numbered from 1 without gaps', () => {
  MIGRATIONS.forEach((m, i) => assert.equal(m.version, i + 1));
});

test('STRICT rejects a wrong type and CHECK constraints guard the columns', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const uid = insertUser(db);
  const hid = insertHousehold(db);
  assert.throws(() => db.prepare('INSERT INTO households (name, version, created_at) VALUES (?, ?, ?)').run('X', 'abc', T0), /cannot store TEXT value in INTEGER column/);
  assert.throws(() => db.prepare('INSERT INTO households (name, created_at) VALUES (?, ?)').run('', T0), /CHECK/);
  assert.throws(() => db.prepare('INSERT INTO users (email, password_hash, eat_first_days, created_at, password_changed_at) VALUES (?, ?, 8, ?, ?)').run('b@test.local', 'h', T0, T0), /CHECK/);
  assert.throws(() => db.prepare('INSERT INTO items (household_id, name, expiry, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(hid, 'Milk', '15/06/2026', T0, T0), /CHECK/);
  assert.throws(() => db.prepare('INSERT INTO memberships (user_id, household_id, role, joined_at) VALUES (?, ?, ?, ?)').run(uid, hid, 'admin', T0), /CHECK/);
  db.close();
});

test('emails are unique and a household has at most one owner', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const a = insertUser(db, 'a@test.local');
  const b = insertUser(db, 'b@test.local');
  assert.throws(() => insertUser(db, 'a@test.local'), /UNIQUE/);
  const hid = insertHousehold(db);
  const join = db.prepare('INSERT INTO memberships (user_id, household_id, role, joined_at) VALUES (?, ?, ?, ?)');
  join.run(a, hid, 'owner', T0);
  assert.throws(() => join.run(b, hid, 'owner', T0), /UNIQUE/);
  join.run(b, hid, 'member', T0);
  db.close();
});

test('foreign keys cascade household deletion and set added_by to NULL on user deletion', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const uid = insertUser(db);
  const hid = insertHousehold(db);
  db.prepare('INSERT INTO memberships (user_id, household_id, role, joined_at) VALUES (?, ?, ?, ?)').run(uid, hid, 'owner', T0);
  const itemId = db.prepare('INSERT INTO items (household_id, name, expiry, added_by_user_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(hid, 'Milk', '2026-06-20', uid, T0, T0).lastInsertRowid;
  assert.throws(() => db.prepare('INSERT INTO items (household_id, name, expiry, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(999, 'X', '2026-06-20', T0, T0), /FOREIGN KEY/);
  db.prepare('DELETE FROM users WHERE id = ?').run(uid);
  assert.equal(db.prepare('SELECT added_by_user_id FROM items WHERE id = ?').get(itemId).added_by_user_id, null);
  assert.equal(db.prepare('SELECT count(*) AS n FROM memberships').get().n, 0);
  db.prepare('DELETE FROM households WHERE id = ?').run(hid);
  assert.equal(db.prepare('SELECT count(*) AS n FROM items').get().n, 0);
  db.close();
});

test('invites must be a well-formed link or emailed invite', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const hid = insertHousehold(db);
  const ins = db.prepare('INSERT INTO invites (household_id, kind, code, token_hash, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  ins.run(hid, 'link', 'ABCD-1234', null, null, T0, T0);
  assert.throws(() => ins.run(hid, 'link', 'ABCE-1234', null, null, T0, T0), /UNIQUE/, 'one live link per household');
  assert.throws(() => ins.run(hid, 'email', null, null, 'x@test.local', T0, T0), /CHECK/);
  ins.run(hid, 'email', null, Buffer.alloc(32, 1), 'x@test.local', T0, T0);
  db.close();
});

test('item ids are never reused (AUTOINCREMENT)', () => {
  const db = openDatabase(':memory:', { nowIso: () => T0 });
  const hid = insertHousehold(db);
  const ins = db.prepare('INSERT INTO items (household_id, name, expiry, created_at, updated_at) VALUES (?, ?, ?, ?, ?)');
  const first = ins.run(hid, 'A', '2026-06-20', T0, T0).lastInsertRowid;
  db.prepare('DELETE FROM items WHERE id = ?').run(first);
  const second = ins.run(hid, 'B', '2026-06-20', T0, T0).lastInsertRowid;
  assert.ok(second > first);
  db.close();
});
