// Households, invites, join and members (design.md API "Household, invites, members"; Rules 39 to 41, 43, 45,
// 47, 57, 59, 64, 65, 85). Every member and invite query is scoped to the viewer's household (Rule 41).
import { HttpError } from '../http/respond.js';
import { transaction } from '../repos/tx.js';
import { createHouseholdRepo } from '../repos/households.js';
import { createUserRepo } from '../repos/users.js';
import { createInviteRepo } from '../repos/invites.js';
import { createBillingRepo } from '../repos/billing.js';
import { createAuditRepo } from '../repos/audit.js';
import { createWindowLimiter } from '../auth/rate-limit.js';
import { hashToken, newToken } from '../auth/sessions.js';
import { toIso } from '../clock.js';
import { inviteMessage } from '../mail/templates.js';
import { fieldsError } from './account.js';
import { newLinkCode, insertWithRetry } from './invite-codes.js';
import { isLinkCode, isInviteToken } from '../../src/shared/invites.js';
import { normaliseEmail, emailProblem, householdNameFor } from '../../src/shared/validate.js';
import { effectivePlan, PLANS } from '../../src/shared/plans.js';
import { memberLabel } from '../../src/shared/people.js';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
export const INVITE_TTL_MS = 7 * DAY;
const MAX_MEMBERS = PLANS.household.members;
const ID_RE = /^[1-9]\d{0,15}$/;

const notFound = () => new HttpError(404, 'not_found');
const parseId = (raw) => (typeof raw === 'string' && ID_RE.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : null);
/** users row -> memberLabel input. */
const labelOf = (row) => memberLabel(row ? { displayName: row.display_name, email: row.email } : null);

function rateLimited(retryAfterSeconds) {
  return new HttpError(429, 'rate_limited', { params: { retryAfterSeconds }, headers: { 'Retry-After': String(retryAfterSeconds) } });
}

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string, nowMs: () => number},
 *   outbox: {write: (msg: object) => unknown}, provider?: {cancelAtPeriodEnd: (id: string) => void},
 *   log?: {error: (err: unknown) => void}}} deps
 */
export function createHouseholdService({ db, clock, outbox, provider, log }) {
  const households = createHouseholdRepo(db);
  const users = createUserRepo(db);
  const invites = createInviteRepo(db);
  const billing = createBillingRepo(db);
  const audit = createAuditRepo(db);

  // Rule 57: in memory, injected clock. X-Forwarded-For is never read.
  const limits = {
    lookup: createWindowLimiter({ clock, limit: 60, windowMs: MINUTE }),
    join: createWindowLimiter({ clock, limit: 60, windowMs: MINUTE }),
    emailed: createWindowLimiter({ clock, limit: 20, windowMs: DAY }),
  };
  const limiters = Object.values(limits);
  const hitOrThrow = (limiter, key) => {
    const r = limiter.hit(key);
    if (!r.ok) throw rateLimited(r.retryAfterSeconds);
  };

  /** The viewer's membership with its effective plan, or 403 no_household (Rules 39, 76). */
  function member(userId) {
    const m = households.membershipOf(userId);
    if (!m) {
      const u = users.byId(userId);
      throw new HttpError(403, 'no_household', { params: { name: u && u.former_household_name ? u.former_household_name : '' } });
    }
    return { ...m, plan: effectivePlan(m.subscription, clock.nowIso()) };
  }

  function owner(userId) {
    const m = member(userId);
    if (m.role !== 'owner') throw new HttpError(403, 'owner_only', { context: 'household' });
    return m;
  }

  /** Rule 65: creating an invite or link needs the owner, the Household plan and fewer than 6 members. */
  function inviter(userId) {
    const m = owner(userId);
    if (m.plan !== 'household') throw new HttpError(403, 'plan_required');
    if (m.memberCount >= MAX_MEMBERS) throw new HttpError(409, 'household_full');
    return m;
  }

  /**
   * What a code or token points at (Rules 59, 64, 65). Live means: not cancelled, not expired, an emailed invite not
   * yet used, the household not orphaned and still effectively on Household.
   * @returns {{status: 'ok' | 'full' | 'invalid' | 'unknown', invite?: object, household?: object, ownerLabel?: string}}
   */
  function resolve(code) {
    let row = null;
    if (isLinkCode(code)) row = invites.byCode(code);
    else if (isInviteToken(code)) row = invites.byTokenHash(hashToken(code));
    if (!row) return { status: 'unknown' };
    const household = households.byId(row.household_id);
    const ownerRow = households.ownerOf(row.household_id) ?? (row.created_by_user_id ? users.byId(row.created_by_user_id) : null);
    const ownerLabel = labelOf(ownerRow);
    const now = clock.nowIso();
    const live = row.cancelled_at === null && row.expires_at > now && (row.kind === 'link' || row.used_at === null)
      && household.orphanedAt === null && effectivePlan(household.subscription, now) === 'household';
    if (!live) return { status: 'invalid', ownerLabel };
    if (household.memberCount >= MAX_MEMBERS) return { status: 'full', invite: row, household, ownerLabel };
    return { status: 'ok', invite: row, household, ownerLabel };
  }

  function inviteError(r) {
    if (r.status === 'invalid') return new HttpError(410, 'invite_invalid', { params: { ownerLabel: r.ownerLabel } });
    if (r.status === 'full') return new HttpError(409, 'household_full', { params: { household: r.household.name } });
    return new HttpError(404, 'invite_invalid');
  }

  /** Inside a transaction: the user joins as member (Rule 64); an emailed invite is used up. */
  function admit(userId, r, at) {
    households.addMember(userId, r.household.id, 'member', at);
    if (r.invite.kind === 'email') invites.markUsed(r.invite.id, userId, at);
    users.setFormer(userId, null, null);
    households.bumpVersion(r.household.id);
  }

  /** Rules 47, 85: an orphaned household's paying subscription moves to cancel at period end, through the provider. */
  function cancelOrphanSubscription(householdId) {
    const sub = billing.subscriptionOf(householdId);
    if (!sub || sub.status !== 'active' || sub.cancel_at_period_end === 1 || !provider) return;
    try {
      provider.cancelAtPeriodEnd(sub.provider_subscription_id);
    } catch (err) {
      if (log) log.error(err);
    }
  }

  /** Inside a transaction: `m` leaves its household (join elsewhere); returns true when that orphans it (Rule 47). */
  function departForJoin(userId, m, at) {
    households.removeMember(m.householdId, userId);
    households.bumpVersion(m.householdId);
    audit.write('member.left', { at, householdId: m.householdId, actorUserId: userId, targetType: 'user', targetId: userId });
    if (m.memberCount > 1) return false;
    households.setOrphaned(m.householdId, at);
    const cancelled = invites.cancelAll(m.householdId, at);
    audit.write('household.orphaned', { at, householdId: m.householdId, targetType: 'household', targetId: m.householdId, detail: { invitesCancelled: cancelled } });
    return true;
  }

  /** The member row of a target in the owner's household; self, foreign and unknown ids are the same 404 (Rule 41). */
  function otherMember(m, userId, rawId) {
    const id = parseId(rawId);
    const target = id === null || id === userId ? null : households.memberIn(m.householdId, id);
    if (!target) throw notFound();
    return target.user_id;
  }

  return {
    limiters,
    resolve,
    admit,

    /** GET /api/household. */
    get(userId) {
      const m = member(userId);
      const body = {
        name: m.name,
        role: m.role,
        plan: m.plan,
        memberLimit: PLANS[m.plan].members,
        members: households.members(m.householdId).map((r) => ({
          userId: r.user_id, label: labelOf(r), email: r.email, role: r.role, joinedAt: r.joined_at,
        })),
      };
      if (m.role === 'owner') {
        const now = clock.nowIso();
        body.invites = invites.liveEmail(m.householdId, now).map((r) => ({ id: r.id, email: r.email, expiresAt: r.expires_at }));
        const link = invites.liveLink(m.householdId, now);
        body.link = link ? { code: link.code, path: `/join/${link.code}`, expiresAt: link.expires_at } : null;
      }
      return body;
    },

    /** POST /api/households: a user without a household starts one (ux.md J11.3 "Start a new household"). */
    create(userId) {
      const existing = households.membershipOf(userId);
      if (existing) throw new HttpError(409, 'already_in_household', { params: { current: existing.name, target: existing.name } });
      const u = users.byId(userId);
      const name = householdNameFor({ displayName: u.display_name, email: u.email });
      return transaction(db, () => {
        const at = clock.nowIso();
        const id = households.insert(name, at);
        households.addMember(userId, id, 'owner', at);
        users.setFormer(userId, null, null);
        return { household: { id, name, role: 'owner' } };
      });
    },

    /** POST /api/household/invites (Rules 57, 65, 90): the token goes only into the email; SHA-256 is stored. */
    createInvite(userId, body) {
      const m = inviter(userId);
      const problem = emailProblem(typeof body.email === 'string' ? body.email : '');
      if (problem) throw fieldsError([{ field: 'email', code: problem }]);
      const email = normaliseEmail(body.email);
      const existing = users.byEmail(email);
      if (existing && households.memberIn(m.householdId, existing.id)) throw new HttpError(409, 'already_member', { params: { email } });
      hitOrThrow(limits.emailed, String(m.householdId));
      return transaction(db, () => {
        const nowMs = clock.nowMs();
        const at = toIso(nowMs);
        const replaced = invites.cancelEmailTo(m.householdId, email, at);
        if (replaced) audit.write('invite.cancelled', { at, householdId: m.householdId, actorUserId: userId, detail: { count: replaced } });
        const token = newToken();
        const expiresAt = toIso(nowMs + INVITE_TTL_MS);
        const id = invites.insertEmail({ householdId: m.householdId, tokenHash: hashToken(token), email, userId, nowIso: at, expiresAt });
        outbox.write(inviteMessage({ to: email, token, ownerLabel: labelOf(users.byId(userId)), householdName: m.name }));
        return { invite: { id, email, expiresAt } };
      });
    },

    /** DELETE /api/household/invites/:id. */
    cancelInvite(userId, rawId) {
      const m = owner(userId);
      const id = parseId(rawId);
      transaction(db, () => {
        const at = clock.nowIso();
        if (id === null || !invites.cancelOne(m.householdId, id, at)) throw notFound();
        audit.write('invite.cancelled', { at, householdId: m.householdId, actorUserId: userId, targetType: 'invite', targetId: id });
      });
    },

    /** POST /api/household/link: replaces any live link (Rule 65). */
    makeLink(userId) {
      const m = inviter(userId);
      return transaction(db, () => {
        const nowMs = clock.nowMs();
        const at = toIso(nowMs);
        const expiresAt = toIso(nowMs + INVITE_TTL_MS);
        const replaced = invites.cancelLinks(m.householdId, at);
        const code = insertWithRetry(() => newLinkCode(), (c) => invites.insertLink({ householdId: m.householdId, code: c, userId, nowIso: at, expiresAt }));
        if (replaced) audit.write('invite.link_rotated', { at, householdId: m.householdId, actorUserId: userId });
        return { code, path: `/join/${code}`, expiresAt };
      });
    },

    /** GET /api/invites/:code (Rules 57, 59): only the household name and the owner label. */
    lookup(code, ip) {
      hitOrThrow(limits.lookup, ip);
      const r = resolve(code);
      if (r.status !== 'ok') throw inviteError(r);
      return { householdName: r.household.name, ownerLabel: r.ownerLabel };
    },

    /** POST /api/join (Rules 47, 64). */
    join(userId, body, ip) {
      hitOrThrow(limits.join, ip);
      const code = typeof body.code === 'string' ? body.code : '';
      const confirmName = typeof body.confirmName === 'string' ? body.confirmName : null;
      let orphaned = null;
      const householdName = transaction(db, () => {
        const r = resolve(code);
        if (r.status !== 'ok' && r.status !== 'full') throw inviteError(r);
        const m = households.membershipOf(userId);
        if (m && m.householdId === r.household.id) return r.household.name;
        if (r.status === 'full') throw inviteError(r);
        const at = clock.nowIso();
        if (m) {
          if (m.role === 'owner' && m.memberCount > 1) throw new HttpError(409, 'owner_must_transfer');
          if (confirmName === null) throw new HttpError(409, 'already_in_household', { params: { current: m.name, target: r.household.name } });
          if (confirmName !== r.household.name) throw new HttpError(400, 'confirm_mismatch', { params: { household: r.household.name } });
          if (departForJoin(userId, m, at)) orphaned = m.householdId;
        }
        admit(userId, r, at);
        return r.household.name;
      });
      if (orphaned !== null) cancelOrphanSubscription(orphaned);
      return { householdName };
    },

    /** DELETE /api/household/members/:userId. */
    removeMember(userId, rawId) {
      const m = owner(userId);
      const target = otherMember(m, userId, rawId);
      transaction(db, () => {
        const at = clock.nowIso();
        households.removeMember(m.householdId, target);
        users.setFormer(target, m.name, 'removed');
        households.bumpVersion(m.householdId);
        audit.write('member.removed', { at, householdId: m.householdId, actorUserId: userId, targetType: 'user', targetId: target });
      });
    },

    /** POST /api/household/members/:userId/owner: both role changes in one transaction (Rule 40). */
    transferOwnership(userId, rawId) {
      const m = owner(userId);
      const target = otherMember(m, userId, rawId);
      transaction(db, () => {
        const at = clock.nowIso();
        households.setRole(m.householdId, userId, 'member');
        households.setRole(m.householdId, target, 'owner');
        households.bumpVersion(m.householdId);
        audit.write('ownership.transferred', { at, householdId: m.householdId, actorUserId: userId, targetType: 'user', targetId: target });
      });
    },

    /** POST /api/household/leave (ux.md J11.4, J11.5). */
    leave(userId, body) {
      const m = member(userId);
      if (m.memberCount === 1) throw new HttpError(409, 'only_member');
      if (m.role === 'owner') throw new HttpError(409, 'owner_must_transfer');
      if (body.confirmName !== m.name) throw new HttpError(400, 'confirm_mismatch', { params: { household: m.name } });
      transaction(db, () => {
        const at = clock.nowIso();
        households.removeMember(m.householdId, userId);
        users.setFormer(userId, m.name, 'left');
        households.bumpVersion(m.householdId);
        audit.write('member.left', { at, householdId: m.householdId, actorUserId: userId, targetType: 'user', targetId: userId });
      });
    },
  };
}
