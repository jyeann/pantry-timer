// Items service (design.md API "Items", Rules 41 to 45, 67, 68). Names and dates are normalised and checked
// by the REUSED base validateInput (src/items.js, frozen by Rule 101).
import { HttpError } from '../http/respond.js';
import { transaction } from '../repos/tx.js';
import { createItemRepo } from '../repos/items.js';
import { createHouseholdRepo } from '../repos/households.js';
import { createUserRepo } from '../repos/users.js';
import { createAuditRepo } from '../repos/audit.js';
import { fieldsError } from './account.js';
import { validateInput, sortItems } from '../../src/items.js';
import { effectivePlan, addCheck, PLANS } from '../../src/shared/plans.js';
import { memberLabel } from '../../src/shared/people.js';

const ID_RE = /^[1-9]\d{0,15}$/;
const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9-]{8,64}$/;
const BATCH = 'SELECT count, version FROM import_batches WHERE household_id = ? AND idempotency_key = ?';
const INSERT_BATCH = 'INSERT INTO import_batches (household_id, idempotency_key, count, created_at, version) VALUES (?, ?, ?, ?, ?)';
export const IMPORT_MAX = 1000;

/** A path id as a safe positive integer, or null (then it is "not found", Rule 41). */
export function parseItemId(raw) {
  if (typeof raw !== 'string' || !ID_RE.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/** ServerItem (design.md Interfaces): addedBy null means a former member (Rule 44). */
export function toServerItem(row) {
  return { id: row.id, name: row.name, expiry: row.expiry, addedBy: row.adder ? memberLabel(row.adder) : null };
}

const notFound = () => new HttpError(404, 'not_found');

/** Base validateInput results as API field problems (design.md API POST /api/items 400 fields). */
function checkInput(body) {
  const v = validateInput(typeof body.name === 'string' ? body.name : '', typeof body.expiry === 'string' ? body.expiry : '');
  if (v.ok) return v;
  const problems = [];
  if (v.errors.name) problems.push({ field: 'name', code: 'required' });
  if (v.errors.date) problems.push({ field: 'expiry', code: 'invalid' });
  throw fieldsError(problems);
}

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string}}} deps
 */
export function createItemService({ db, clock }) {
  const items = createItemRepo(db);
  const households = createHouseholdRepo(db);
  const users = createUserRepo(db);
  const audit = createAuditRepo(db);
  const batch = db.prepare(BATCH);
  const insertBatch = db.prepare(INSERT_BATCH);

  /** The viewer's household context, or 403 no_household with the former name (Rules 39, 76). */
  function viewer(userId) {
    const m = households.membershipOf(userId);
    if (!m) {
      const u = users.byId(userId);
      throw new HttpError(403, 'no_household', { params: { name: u && u.former_household_name ? u.former_household_name : '' } });
    }
    const plan = effectivePlan(m.subscription, clock.nowIso());
    const readOnly = plan === 'free' && m.role !== 'owner' && m.memberCount > 1;
    return { userId, householdId: m.householdId, name: m.name, role: m.role, plan, readOnly };
  }

  /** Rule 68: write permission comes after membership and before validation. */
  function writer(userId) {
    const v = viewer(userId);
    if (v.readOnly) throw new HttpError(403, 'read_only');
    return v;
  }

  function etagFor(v, version) {
    return `W/"${v.householdId}.${version}.${v.role}.${v.plan}"`;
  }

  return {
    /**
     * Membership then write permission, exactly as POST /api/items: 403 no_household, 403 read_only (Rule 68).
     * Shared with POST /api/lookup (change 2 Rule 106, ticket T8). @returns the viewer context
     */
    writerOf: writer,
    /** GET /api/items (Rule 43). */
    list(userId) {
      const v = viewer(userId);
      const version = items.version(v.householdId);
      const rows = items.list(v.householdId);
      return {
        etag: etagFor(v, version),
        body: {
          version,
          household: { name: v.name, plan: v.plan, role: v.role, readOnly: v.readOnly, itemCount: rows.length, itemLimit: PLANS[v.plan].items },
          items: rows.map(toServerItem),
        },
      };
    },

    /** GET /api/items/:id: live items of the viewer's household only (Rule 41). */
    get(userId, rawId) {
      const v = viewer(userId);
      const id = parseItemId(rawId);
      const row = id === null ? null : items.find(v.householdId, id);
      if (!row || row.deletedAt) throw notFound();
      return { item: toServerItem(row) };
    },

    /** True when the id is a live item of the user's household (page /app/items/:id, Rule 62). */
    isLive(userId, rawId) {
      const m = households.membershipOf(userId);
      const id = parseItemId(rawId);
      if (!m || id === null) return false;
      const row = items.find(m.householdId, id);
      return Boolean(row && !row.deletedAt);
    },

    /**
     * POST /api/items/import (Rule 79): all or nothing, items inserted in sortItems order; a repeated
     * Idempotency-Key returns the first result.
     * @returns {{imported: number, version: number}}
     */
    importItems(userId, body, key) {
      const v = writer(userId);
      if (typeof key !== 'string' || !IDEMPOTENCY_KEY_RE.test(key)) throw new HttpError(400, 'idempotency_key_required');
      const first = batch.get(v.householdId, key);
      if (first) return { imported: first.count, version: first.version };
      const raw = body.items;
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > IMPORT_MAX) throw new HttpError(400, 'invalid_items');
      const valid = [];
      for (let i = 0; i < raw.length; i += 1) {
        const it = raw[i];
        const r = it && typeof it === 'object' && typeof it.name === 'string' && typeof it.expiry === 'string'
          ? validateInput(it.name, it.expiry) : { ok: false };
        if (!r.ok) throw new HttpError(400, 'invalid_items');
        valid.push({ id: i, name: r.name, expiry: r.expiry });
      }
      return transaction(db, () => {
        const again = batch.get(v.householdId, key);
        if (again) return { imported: again.count, version: again.version };
        const count = items.count(v.householdId);
        const check = addCheck({ plan: v.plan, count, adding: valid.length });
        if (!check.ok) throw new HttpError(403, check.code, { params: { room: check.room } });
        const at = clock.nowIso();
        for (const it of sortItems(valid)) items.insert({ householdId: v.householdId, name: it.name, expiry: it.expiry, userId, nowIso: at });
        households.bumpVersion(v.householdId);
        const version = items.version(v.householdId);
        insertBatch.run(v.householdId, key, valid.length, at, version);
        audit.write('import.completed', { at, householdId: v.householdId, actorUserId: userId, targetType: 'household', targetId: v.householdId, detail: { count: valid.length } });
        return { imported: valid.length, version };
      });
    },

    /** POST /api/items in the Rule 67 order: membership, write permission, validation, then addCheck. */
    create(userId, body) {
      const v = writer(userId);
      const input = checkInput(body);
      return transaction(db, () => {
        const count = items.count(v.householdId);
        const check = addCheck({ plan: v.plan, count, adding: 1 });
        if (!check.ok) throw new HttpError(403, check.code, { params: { room: check.room } });
        const id = items.insert({ householdId: v.householdId, name: input.name, expiry: input.expiry, userId, nowIso: clock.nowIso() });
        households.bumpVersion(v.householdId);
        return {
          item: toServerItem(items.find(v.householdId, id)),
          version: items.version(v.householdId),
          itemCount: count + 1,
        };
      });
    },

    /** PATCH /api/items/:id: 404 for foreign or unknown ids, 410 for an own removed item (Rule 42). */
    update(userId, rawId, body) {
      const v = writer(userId);
      const id = parseItemId(rawId);
      const row = id === null ? null : items.find(v.householdId, id);
      if (!row) throw notFound();
      if (row.deletedAt) throw new HttpError(410, 'item_removed');
      const input = checkInput(body);
      return transaction(db, () => {
        if (!items.update({ householdId: v.householdId, id, name: input.name, expiry: input.expiry, userId, nowIso: clock.nowIso() })) {
          throw new HttpError(410, 'item_removed');
        }
        households.bumpVersion(v.householdId);
        return { item: toServerItem(items.find(v.householdId, id)), version: items.version(v.householdId) };
      });
    },

    /** DELETE /api/items/:id: soft delete; an own item that is already removed is still 204 (Rule 42). */
    remove(userId, rawId) {
      const v = writer(userId);
      const id = parseItemId(rawId);
      const row = id === null ? null : items.find(v.householdId, id);
      if (!row) throw notFound();
      if (row.deletedAt) return;
      transaction(db, () => {
        const at = clock.nowIso();
        if (!items.softDelete({ householdId: v.householdId, id, userId, nowIso: at })) return;
        households.bumpVersion(v.householdId);
        audit.write('item.deleted', { at, householdId: v.householdId, actorUserId: userId, targetType: 'item', targetId: id });
      });
    },
  };
}
