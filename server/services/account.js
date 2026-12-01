// Accounts: sign-up, sign-in, sign-out, /api/me, forgot and reset (design.md API "Account and session",
// Auth and sessions, Rules 39, 48 to 59). Errors are thrown as HttpError with copy.js messages (Rule 38).
import { HttpError } from '../http/respond.js';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../auth/passwords.js';
import { createWindowLimiter, createSignInLimiter } from '../auth/rate-limit.js';
import { transaction } from '../repos/tx.js';
import { createUserRepo } from '../repos/users.js';
import { createHouseholdRepo } from '../repos/households.js';
import { createAuditRepo } from '../repos/audit.js';
import { passwordResetMessage } from '../mail/templates.js';
import { normaliseEmail, emailProblem, normaliseDisplayName, householdNameFor, signupProblems, resetProblems } from '../../src/shared/validate.js';
import { isValidTimeZone } from '../../src/shared/zone.js';
import { effectivePlan, effectiveWindow } from '../../src/shared/plans.js';
import { fieldMessage } from '../../src/shared/copy.js';

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

/** 400 with every field problem; the first problem gives the top-level code and message (design.md API error shape). */
export function fieldsError(problems) {
  const fields = {};
  for (const p of problems) {
    const f = { code: p.code, message: fieldMessage(p.field, p.code, p.params) };
    if (p.params) f.params = p.params;
    fields[p.field] = f;
  }
  const first = problems[0];
  return new HttpError(400, first.code, { params: first.params, fields, message: fields[first.field].message });
}

function rateLimited(retryAfterSeconds, context) {
  return new HttpError(429, 'rate_limited', { params: { retryAfterSeconds }, headers: { 'Retry-After': String(retryAfterSeconds) }, context });
}

const isUniqueViolation = (err) => err && typeof err.message === 'string' && err.message.includes('UNIQUE constraint failed: users.email');

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string, nowMs: () => number},
 *   sessions: ReturnType<typeof import('../auth/sessions.js').createSessionStore>,
 *   tokens: ReturnType<typeof import('../auth/tokens.js').createTokenStore>,
 *   outbox: ReturnType<typeof import('../mail/outbox.js').createOutbox>,
 *   production: boolean, log: {error: (err: unknown) => void}, defer?: (fn: () => void) => void,
 *   invites?: {resolve: (code: unknown) => {status: string, ownerLabel?: string}, admit: Function}}} deps
 *   invites: the household service; sign-up with `invite` joins that household (Rule 64)
 */
export function createAccountService({ db, clock, sessions, tokens, outbox, production, log, defer = setImmediate, invites = null }) {
  const users = createUserRepo(db);
  const households = createHouseholdRepo(db);
  const audit = createAuditRepo(db);

  // Rules 56 and 57: in memory, injected clock, reset on restart. X-Forwarded-For is never read.
  const limits = {
    signup: createWindowLimiter({ clock, limit: 50, windowMs: HOUR }),
    signinIp: createWindowLimiter({ clock, limit: 100, windowMs: 10 * MINUTE }),
    signinEmail: createSignInLimiter({ clock }),
    forgotIp: createWindowLimiter({ clock, limit: 50, windowMs: HOUR }),
    forgotEmail: createWindowLimiter({ clock, limit: 3, windowMs: HOUR }),
    resetIp: createWindowLimiter({ clock, limit: 50, windowMs: 10 * MINUTE }),
  };

  const limiters = Object.values(limits);

  function hitOrThrow(limiter, key, context) {
    const r = limiter.hit(key);
    if (!r.ok) throw rateLimited(r.retryAfterSeconds, context);
  }

  /** Rule 53: a new session, and the one the request came with is deleted (fixation). */
  function freshSession(userId, oldToken) {
    sessions.remove(oldToken);
    return sessions.create(userId);
  }

  function sendReset(email) {
    if (!limits.forgotEmail.hit(email).ok) return; // Rule 57: silent
    const user = users.byEmail(email);
    if (!user) return;
    const token = transaction(db, () => tokens.issueReset(user.id));
    outbox.write(passwordResetMessage({ to: user.email, token }));
  }

  return {
    limiters,
    /**
     * POST /api/users. Creates the user, a household named after them and the owner membership in one transaction.
     * With a valid `invite` the user joins that household as member instead; with an invalid one they get their own
     * household and `invite.inviteInvalid` (Rule 64).
     * @returns {Promise<{token: string, csrfToken: string, invite: null | {joined: boolean, inviteInvalid?: object}}>}
     */
    async signUp(body, { ip, oldToken }) {
      hitOrThrow(limits.signup, ip);
      const problems = signupProblems({ email: body.email, password: body.password, agreeTerms: body.agreeTerms });
      if (problems.length) throw fieldsError(problems);
      const email = normaliseEmail(body.email);
      if (users.byEmail(email)) throw new HttpError(409, 'email_taken');
      const passwordHash = await hashPassword(body.password);
      const displayName = normaliseDisplayName(body.displayName);
      const timeZone = isValidTimeZone(body.timeZone) ? body.timeZone : 'UTC';
      const wantsInvite = invites !== null && body.invite !== undefined && body.invite !== null;
      let userId;
      let invite = null;
      try {
        userId = transaction(db, () => {
          const nowIso = clock.nowIso();
          const id = users.insert({ email, passwordHash, displayName, timeZone, nowIso });
          const r = wantsInvite ? invites.resolve(body.invite) : null;
          if (r && r.status === 'ok') {
            invites.admit(id, r, nowIso);
            invite = { joined: true };
            return id;
          }
          const householdId = households.insert(householdNameFor({ displayName, email }), nowIso);
          households.addMember(id, householdId, 'owner', nowIso);
          if (r) invite = { joined: false, inviteInvalid: r.ownerLabel === undefined ? {} : { ownerLabel: r.ownerLabel } };
          return id;
        });
      } catch (err) {
        if (isUniqueViolation(err)) throw new HttpError(409, 'email_taken');
        throw err;
      }
      return { ...freshSession(userId, oldToken), invite };
    },

    /** POST /api/session (Rules 51, 56, 59). */
    async signIn(body, { ip, oldToken }) {
      hitOrThrow(limits.signinIp, ip, 'signin');
      const email = normaliseEmail(body.email);
      const blocked = limits.signinEmail.blockedFor(email);
      if (blocked) throw rateLimited(blocked, 'signin');
      const user = email ? users.byEmail(email) : null;
      const password = typeof body.password === 'string' ? body.password : '';
      const ok = await verifyPassword(password, user ? user.password_hash : DUMMY_HASH, { production });
      if (!user || !ok) {
        const lock = limits.signinEmail.fail(email);
        if (lock) throw rateLimited(lock, 'signin');
        throw new HttpError(401, 'bad_credentials');
      }
      limits.signinEmail.succeed(email);
      if (isValidTimeZone(body.timeZone) && body.timeZone !== user.time_zone) users.setTimeZone(user.id, body.timeZone);
      return freshSession(user.id, oldToken);
    },

    /** DELETE /api/session (Rule 53). */
    signOut(token) {
      sessions.remove(token);
    },

    /** GET /api/me. @returns {object | null} null when the user no longer exists */
    me(session) {
      const u = users.byId(session.userId);
      if (!u) return null;
      const m = households.membershipOf(u.id);
      const plan = m ? effectivePlan(m.subscription, clock.nowIso()) : 'free';
      return {
        user: {
          id: u.id,
          email: u.email,
          displayName: u.display_name,
          timeZone: u.time_zone,
          eatFirstDays: u.eat_first_days,
          effectiveEatFirstDays: effectiveWindow(plan, u.eat_first_days),
          remindersOn: u.reminders_on === 1,
        },
        household: m ? { id: m.householdId, name: m.name, role: m.role, plan, readOnly: plan === 'free' && m.role !== 'owner' && m.memberCount > 1 } : null,
        formerHousehold: u.former_household_name ? { name: u.former_household_name, reason: u.former_reason } : null,
        csrfToken: session.csrfToken,
      };
    },

    /** Household id of a user, or null (page membership checks, Rule 62). */
    householdIdOf(userId) {
      const m = households.membershipOf(userId);
      return m ? m.householdId : null;
    },

    /** POST /api/password/forgot: the same 202 for everyone; the email is written after the response (Rule 59). */
    forgot(body, { ip }) {
      hitOrThrow(limits.forgotIp, ip);
      const problem = emailProblem(body.email);
      if (problem) throw fieldsError([{ field: 'email', code: problem }]);
      const email = normaliseEmail(body.email);
      defer(() => {
        try { sendReset(email); } catch (err) { log.error(err); }
      });
    },

    /** POST /api/password/reset/check (Rule 58). */
    resetCheck(body, { ip }) {
      hitOrThrow(limits.resetIp, ip);
      if (!tokens.findReset(body.token)) throw new HttpError(400, 'token_invalid');
    },

    /** POST /api/password/reset: new password, token used, every session revoked, in one transaction (Rules 53, 58). */
    async reset(body, { ip }) {
      hitOrThrow(limits.resetIp, ip);
      if (!tokens.findReset(body.token)) throw new HttpError(400, 'token_invalid');
      const problems = resetProblems({ password: body.password, confirm: body.confirm });
      if (problems.length) throw fieldsError(problems);
      const passwordHash = await hashPassword(body.password);
      transaction(db, () => {
        const found = tokens.findReset(body.token);
        if (!found) throw new HttpError(400, 'token_invalid');
        const at = clock.nowIso();
        users.setPassword(found.userId, passwordHash, at);
        tokens.markUsed(found.tokenHash);
        const revoked = sessions.removeAllForUser(found.userId);
        const householdId = households.membershipOf(found.userId)?.householdId ?? null;
        audit.write('password.reset', { at, householdId, actorUserId: found.userId, targetType: 'user', targetId: found.userId });
        audit.write('sessions.revoked', { at, householdId, actorUserId: found.userId, targetType: 'user', targetId: found.userId, detail: { count: revoked } });
      });
    },
  };
}
