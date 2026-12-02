// Numbered schema migrations (design.md Data model, Rules 36, 95). All pending migrations run in one transaction.
// Every statement is a constant; nothing is built from values.

const V1 = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254),
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '' CHECK (length(display_name) <= 60),
  time_zone TEXT NOT NULL DEFAULT 'UTC',
  eat_first_days INTEGER NOT NULL DEFAULT 3 CHECK (eat_first_days BETWEEN 1 AND 7),
  reminders_on INTEGER NOT NULL DEFAULT 1 CHECK (reminders_on IN (0, 1)),
  former_household_name TEXT,
  former_reason TEXT CHECK (former_reason IN ('removed', 'left')),
  created_at TEXT NOT NULL,
  password_changed_at TEXT NOT NULL
) STRICT;

CREATE TABLE households (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  orphaned_at TEXT
) STRICT;
CREATE INDEX households_orphaned ON households (orphaned_at) WHERE orphaned_at IS NOT NULL;

CREATE TABLE memberships (
  user_id INTEGER PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  household_id INTEGER NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at TEXT NOT NULL
) STRICT;
CREATE INDEX memberships_household ON memberships (household_id, joined_at, user_id);
CREATE UNIQUE INDEX memberships_one_owner ON memberships (household_id) WHERE role = 'owner';

CREATE TABLE items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id INTEGER NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  expiry TEXT NOT NULL CHECK (expiry GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  added_by_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  deleted_at TEXT,
  deleted_by_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL
) STRICT;
CREATE INDEX items_live ON items (household_id, expiry, id) WHERE deleted_at IS NULL;
CREATE INDEX items_deleted ON items (deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE sessions (
  token_hash BLOB PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
) STRICT;
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expires ON sessions (expires_at);

CREATE TABLE tokens (
  token_hash BLOB PRIMARY KEY,
  purpose TEXT NOT NULL CHECK (purpose IN ('password_reset', 'unsubscribe')),
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
) STRICT;
CREATE INDEX tokens_user_purpose ON tokens (user_id, purpose);
CREATE INDEX tokens_expires ON tokens (expires_at);

CREATE TABLE invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id INTEGER NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('link', 'email')),
  code TEXT UNIQUE,
  token_hash BLOB UNIQUE,
  email TEXT,
  created_by_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  used_by_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  cancelled_at TEXT,
  CHECK ((kind = 'link' AND code IS NOT NULL AND token_hash IS NULL)
      OR (kind = 'email' AND token_hash IS NOT NULL AND email IS NOT NULL AND code IS NULL))
) STRICT;
CREATE UNIQUE INDEX invites_one_live_link ON invites (household_id) WHERE kind = 'link' AND cancelled_at IS NULL;
CREATE INDEX invites_household_kind ON invites (household_id, kind);

CREATE TABLE subscriptions (
  household_id INTEGER PRIMARY KEY REFERENCES households (id) ON DELETE CASCADE,
  plan TEXT NOT NULL CHECK (plan = 'household'),
  status TEXT NOT NULL CHECK (status IN ('active', 'ended')),
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
  current_period_start TEXT NOT NULL,
  current_period_end TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_subscription_id TEXT NOT NULL UNIQUE,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX subscriptions_status_end ON subscriptions (status, current_period_end);

CREATE TABLE checkout_sessions (
  id TEXT PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  created_by_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  plan TEXT NOT NULL CHECK (plan = 'household'),
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'completed', 'expired')),
  idempotency_key TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  UNIQUE (household_id, idempotency_key)
) STRICT;

CREATE TABLE billing_events (
  event_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  household_id INTEGER REFERENCES households (id) ON DELETE SET NULL,
  received_at TEXT NOT NULL,
  payload TEXT
) STRICT;
CREATE INDEX billing_events_household ON billing_events (household_id);

CREATE TABLE import_batches (
  household_id INTEGER NOT NULL REFERENCES households (id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  count INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (household_id, idempotency_key)
) STRICT;

CREATE TABLE reminder_sends (
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  item_count INTEGER NOT NULL,
  PRIMARY KEY (user_id, local_date)
) STRICT;

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  household_id INTEGER REFERENCES households (id) ON DELETE SET NULL,
  actor_user_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id INTEGER,
  detail TEXT
) STRICT;
CREATE INDEX audit_household_at ON audit_log (household_id, at);
CREATE INDEX audit_action_at ON audit_log (action, at);
`;

/** @type {ReadonlyArray<{version: number, sql: string}>} */
// Migration 2: an import replay returns the first result, so the batch keeps its version (design.md API import).
const V2 = 'ALTER TABLE import_batches ADD COLUMN version INTEGER NOT NULL DEFAULT 0;';

// Migration 3 (change 2): the shared barcode -> product name cache (design.md Data model, Rule 110, ADR-0011).
// Nothing else is stored: no household, user, raw response or failure. Old code ignores the table (Rollback).
const V3 = `
CREATE TABLE product_names (
  code TEXT PRIMARY KEY CHECK (length(code) IN (8, 13) AND code NOT GLOB '*[^0-9]*'),
  name TEXT CHECK (name IS NULL OR length(name) BETWEEN 1 AND 100),
  fetched_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
) STRICT;
CREATE INDEX product_names_expires ON product_names (expires_at);
CREATE INDEX product_names_fetched ON product_names (fetched_at);
`;

export const MIGRATIONS = Object.freeze([{ version: 1, sql: V1 }, { version: 2, sql: V2 }, { version: 3, sql: V3 }]);

const CREATE_VERSIONS = 'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL) STRICT';
const SELECT_VERSIONS = 'SELECT version FROM schema_migrations';
const INSERT_VERSION = 'INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)';

/**
 * Apply pending migrations in one BEGIN IMMEDIATE transaction; roll everything back on any error.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {string} nowIso applied_at for new rows (from the injected clock, Rule 34)
 * @param {ReadonlyArray<{version: number, sql: string}>} [migrations]
 * @returns {number[]} versions applied now
 */
export function migrate(db, nowIso, migrations = MIGRATIONS) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(CREATE_VERSIONS);
    const done = new Set(db.prepare(SELECT_VERSIONS).all().map((r) => r.version));
    const applied = [];
    const record = db.prepare(INSERT_VERSION);
    for (const m of migrations) {
      if (done.has(m.version)) continue;
      db.exec(m.sql);
      record.run(m.version, nowIso);
      applied.push(m.version);
    }
    db.exec('COMMIT');
    return applied;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
