// Account settings, password change, unsubscribe and account deletion (design.md API "Account and session"
// PATCH /api/me, POST /api/me/password, DELETE /api/me, POST /api/reminders/off; Rules 46, 53, 57, 69, 85, 87).
import { HttpError } from '../http/respond.js';
import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { createWindowLimiter } from '../auth/rate-limit.js';
import { transaction } from '../repos/tx.js';
import { createUserRepo } from '../repos/users.js';
import { createHouseholdRepo } from '../repos/households.js';
import { createBillingRepo } from '../repos/billing.js';
import { createAuditRepo } from '../repos/audit.js';
import { fieldsError } from './account.js';
import { normaliseDisplayName, passwordProblem } from '../../src/shared/validate.js';
import { isValidTimeZone } from '../../src/shared/zone.js';
import { effectivePlan } from '../../src/shared/plans.js';

const MINUTE = 60 * 1000;
const ANONYMISE_AUDIT = "UPDATE audit_log SET target_id = NULL WHERE target_type = 'user' AND target_id = ?";
const DELETE_HOUSEHOLD = 'DELETE FROM households WHERE id = ?';

function rateLimited(retryAfterSeconds, context) {
  return new HttpError(429, 'rate_limited', { params: { retryAfterSeconds }, headers: { 'Retry-After': String(retryAfterSeconds) }, context });
}

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string, nowMs: () => number},
 *   sessions: ReturnType<typeof import('../auth/sessions.js').createSessionStore>,
 *   tokens: ReturnType<typeof import('../auth/tokens.js').createTokenStore>,
 *   provider?: {cancelAtPeriodEnd: (id: string) => void, cancelImmediately: (id: string) => void} | null,
 *   production: boolean}} deps
 */
export function createSettingsService({ db, clock, sessions, tokens, provider = null, production }) {
  const users = createUserRepo(db);
  const households = createHouseholdRepo(db);
  const billing = createBillingRepo(db);
  const audit = createAuditRepo(db);
  const anonymise = db.prepare(ANONYMISE_AUDIT);
  const deleteHousehold = db.prepare(DELETE_HOUSEHOLD);
  // Rule 57: account deletion, 5 failures per user per 10 minutes. Reminders off: 60 per IP per minute.
  const deleteFailures = createWindowLimiter({ clock, limit: 5, windowMs: 10 * MINUTE });
  const unsubscribeIp = createWindowLimiter({ clock, limit: 60, windowMs: MINUTE });
  // Rule 57 (103a (a)): wrong current password on POST /api/me/password, 5 per user per 10 minutes, separate from deletion.
  const passwordFailures = createWindowLimiter({ clock, limit: 5, windowMs: 10 * MINUTE });

  const planOf = (userId) => {
    const m = households.membershipOf(userId);
    return m ? effectivePlan(m.subscription, clock.nowIso()) : 'free';
  };

  return {
    limiters: [deleteFailures, unsubscribeIp, passwordFailures],
    /**
     * PATCH /api/me (Rule 69): every field is checked before anything is stored.
     * @param {number} userId
     * @param {{displayName?: unknown, eatFirstDays?: unknown, remindersOn?: unknown, timeZone?: unknown}} body
     */
    update(userId, body) {
      const has = (k) => Object.hasOwn(body, k) && body[k] !== undefined;
      const plan = planOf(userId);
      if (has('eatFirstDays')) {
        const d = body.eatFirstDays;
        if (!Number.isInteger(d) || d < 1 || d > 7) throw new HttpError(400, 'window_range');
        if (plan !== 'household') throw new HttpError(403, 'plan_required', { context: 'eatWindow' });
      }
      if (has('remindersOn')) {
        if (typeof body.remindersOn !== 'boolean') throw new HttpError(400, 'bad_request');
        if (body.remindersOn && plan !== 'household') throw new HttpError(403, 'plan_required', { context: 'reminders' });
      }
      if (has('timeZone') && !isValidTimeZone(body.timeZone)) throw new HttpError(400, 'bad_request');
      if (has('displayName') && typeof body.displayName !== 'string') throw new HttpError(400, 'bad_request');
      transaction(db, () => {
        if (has('displayName')) users.setDisplayName(userId, normaliseDisplayName(body.displayName));
        if (has('eatFirstDays')) users.setWindow(userId, body.eatFirstDays);
        if (has('remindersOn')) users.setReminders(userId, body.remindersOn);
        if (has('timeZone')) users.setTimeZone(userId, body.timeZone);
        // Display names show on every row (Rule 44), so the household's list changes.
        const m = households.membershipOf(userId);
        if (has('displayName') && m) households.bumpVersion(m.householdId);
      });
    },

    /**
     * POST /api/me/password (Rule 53): a new session for this browser; every other session is deleted.
     * @returns {Promise<{token: string, csrfToken: string}>}
     */
    async changePassword(userId, body, oldToken) {
      const key = String(userId);
      const blocked = passwordFailures.blockedFor(key);
      if (blocked) throw rateLimited(blocked, 'password');
      const user = users.byId(userId);
      const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
      if (!(await verifyPassword(current, user.password_hash, { production }))) {
        passwordFailures.hit(key);
        throw new HttpError(400, 'wrong_password');
      }
      passwordFailures.clear(key);
      const problem = passwordProblem(typeof body.newPassword === 'string' ? body.newPassword : '');
      if (problem) {
        const p = { field: 'password', code: problem.code };
        if (problem.code === 'too_short') p.params = { length: problem.length };
        throw fieldsError([p]);
      }
      const passwordHash = await hashPassword(body.newPassword);
      return transaction(db, () => {
        const at = clock.nowIso();
        users.setPassword(userId, passwordHash, at);
        const revoked = sessions.removeAllForUser(userId);
        const householdId = households.membershipOf(userId)?.householdId ?? null;
        audit.write('password.changed', { at, householdId, actorUserId: userId, targetType: 'user', targetId: userId });
        audit.write('sessions.revoked', { at, householdId, actorUserId: userId, targetType: 'user', targetId: userId, detail: { count: revoked } });
        sessions.remove(oldToken);
        return sessions.create(userId);
      });
    },

    /** POST /api/reminders/off: no session; the token may be used more than once (design.md Auth "Tokens"). */
    remindersOff(body, { ip }) {
      const r = unsubscribeIp.hit(ip);
      if (!r.ok) throw rateLimited(r.retryAfterSeconds);
      const userId = tokens.findUnsubscribe(body.token);
      const user = userId === null ? null : users.byId(userId);
      if (!user) throw new HttpError(400, 'token_invalid', { context: 'unsubscribe' });
      users.setReminders(user.id, false);
      return { email: user.email };
    },

    /**
     * DELETE /api/me in the Rule 46 order, in one BEGIN IMMEDIATE transaction.
     * @param {number} userId
     * @param {{confirmEmail?: unknown, password?: unknown}} body
     */
    async deleteAccount(userId, body) {
      const key = String(userId);
      const blocked = deleteFailures.blockedFor(key);
      if (blocked) throw rateLimited(blocked, 'delete');
      const user = users.byId(userId);
      const password = typeof body.password === 'string' ? body.password : '';
      const passwordOk = await verifyPassword(password, user.password_hash, { production });
      if (body.confirmEmail !== user.email) {
        deleteFailures.hit(key);
        throw new HttpError(400, 'confirm_mismatch', { params: { email: user.email } });
      }
      if (!passwordOk) {
        deleteFailures.hit(key);
        throw new HttpError(400, 'wrong_password');
      }
      transaction(db, () => {
        const at = clock.nowIso();
        const m = households.membershipOf(userId);
        if (m) {
          const sub = billing.subscriptionOf(m.householdId);
          const active = sub && sub.status === 'active';
          const others = households.members(m.householdId).filter((x) => x.user_id !== userId);
          if (others.length === 0) {
            // Step 3: cancel at once through the provider, then delete the household (items, invites cascade).
            if (active && provider) provider.cancelImmediately(sub.provider_subscription_id);
            deleteHousehold.run(m.householdId);
            audit.write('household.deleted', { at, targetType: 'household', detail: { householdId: m.householdId } });
          } else {
            if (m.role === 'owner') {
              // Step 2: the longest-standing member becomes owner; the payer has left (Rule 85).
              households.removeMember(m.householdId, userId);
              households.setRole(m.householdId, others[0].user_id, 'owner');
              audit.write('ownership.transferred', { at, householdId: m.householdId, targetType: 'user', targetId: others[0].user_id });
              if (active && sub.cancel_at_period_end !== 1 && provider) provider.cancelAtPeriodEnd(sub.provider_subscription_id);
            }
            households.removeMember(m.householdId, userId);
            households.bumpVersion(m.householdId);
          }
        }
        // Steps 4 to 7.
        sessions.removeAllForUser(userId);
        tokens.removeAllForUser(userId);
        anonymise.run(userId);
        users.remove(userId);
        audit.write('account.deleted', { at, householdId: m && households.byId(m.householdId) ? m.householdId : null });
      });
    },
  };
}
