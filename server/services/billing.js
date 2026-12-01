// Billing service (design.md API "Billing (stub provider)", Rules 63, 66, 81, 82, 85, 86). Calls only the
// BillingProvider interface (Rule 81); state changes arrive through handleBillingEvent.
import { HttpError } from '../http/respond.js';
import { createBillingRepo, toSubscription } from '../repos/billing.js';
import { createHouseholdRepo } from '../repos/households.js';
import { createUserRepo } from '../repos/users.js';
import { effectivePlan } from '../../src/shared/plans.js';

const KEY_RE = /^[A-Za-z0-9-]{8,64}$/;
const LINE_ITEM = 'Household plan';

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: ReturnType<typeof import('../clock.js').createClock>,
 *   provider: import('../billing/provider.js').BillingProvider}} deps
 */
export function createBillingService({ db, clock, provider }) {
  const billing = createBillingRepo(db);
  const households = createHouseholdRepo(db);
  const users = createUserRepo(db);

  function member(userId) {
    const m = households.membershipOf(userId);
    if (!m) {
      const u = users.byId(userId);
      throw new HttpError(403, 'no_household', { params: { name: u && u.former_household_name ? u.former_household_name : '' } });
    }
    return m;
  }

  /** API "owner-only rule": members get 403 owner_only "Only the owner can change the plan." */
  function owner(userId) {
    const m = member(userId);
    if (m.role !== 'owner') throw new HttpError(403, 'owner_only');
    return m;
  }

  /** GET /api/billing body (API; Rule 86 testMode). */
  function stateOf(m) {
    const sub = billing.subscriptionOf(m.householdId);
    const plan = effectivePlan(toSubscription(sub), clock.nowIso());
    let status = 'free';
    if (plan === 'household') status = sub.cancel_at_period_end === 1 ? 'cancelling' : 'active';
    return {
      plan,
      status,
      renewsOn: status === 'active' ? sub.current_period_end : null,
      endsOn: status === 'cancelling' ? sub.current_period_end : null,
      testMode: true,
      canManage: m.role === 'owner',
    };
  }

  /** The household's subscription while it is effectively Household, else 409 no_subscription. */
  function liveSubscription(m) {
    const sub = billing.subscriptionOf(m.householdId);
    if (!sub || effectivePlan(toSubscription(sub), clock.nowIso()) !== 'household') throw new HttpError(409, 'no_subscription');
    return sub;
  }

  function checkoutStatus(row) {
    return row.status === 'open' && row.expires_at <= clock.nowIso() ? 'expired' : row.status;
  }

  return {
    state: (userId) => stateOf(member(userId)),

    /** POST /api/billing/checkout (Rule 82): a repeated key returns the stored session before the subscribed check. */
    checkout(userId, body, idempotencyKey) {
      const m = owner(userId);
      if (typeof idempotencyKey !== 'string' || !KEY_RE.test(idempotencyKey)) throw new HttpError(400, 'idempotency_key_required');
      if (body.plan !== 'household') throw new HttpError(400, 'bad_request');
      const existing = billing.checkoutByKey(m.householdId, idempotencyKey);
      if (existing) return { sessionId: existing.id, url: `/checkout?session=${existing.id}` };
      if (stateOf(m).plan === 'household') throw new HttpError(409, 'already_subscribed');
      return provider.createCheckoutSession({ householdId: m.householdId, plan: 'household', idempotencyKey, userId });
    },

    /** GET /api/billing/checkout/:id (owner; own household only, Rule 41). */
    checkoutSession(userId, id) {
      const m = owner(userId);
      const row = billing.checkoutFor(id, m.householdId);
      if (!row) throw new HttpError(404, 'not_found');
      return { lineItem: LINE_ITEM, amountCents: row.amount_cents, currency: row.currency, status: checkoutStatus(row), testMode: true };
    },

    /** POST /api/billing/checkout/:id/confirm: idempotent; a completed session returns the current state (Rule 82). */
    confirm(userId, id) {
      const m = owner(userId);
      const row = billing.checkoutFor(id, m.householdId);
      if (!row) throw new HttpError(404, 'not_found');
      if (row.status !== 'completed' && stateOf(m).plan === 'household') throw new HttpError(410, 'checkout_failed');
      provider.confirmTestCheckout(row.id);
      return stateOf(member(userId));
    },

    /** POST /api/billing/cancel: idempotent. */
    cancel(userId) {
      const m = owner(userId);
      const sub = liveSubscription(m);
      if (sub.cancel_at_period_end !== 1) provider.cancelAtPeriodEnd(sub.provider_subscription_id);
      return stateOf(member(userId));
    },

    /** POST /api/billing/resume: idempotent; only the current owner (Rule 85). */
    resume(userId) {
      const m = owner(userId);
      const sub = liveSubscription(m);
      if (sub.cancel_at_period_end === 1) provider.resume(sub.provider_subscription_id);
      return stateOf(member(userId));
    },

    /** Renewals and plan ends due now (Rule 85); the scheduler and the dev control call this. */
    tick: () => provider.tick(clock.now()),

    /**
     * Rule 63 steps 1 and 2: move the clock to the caller's household period end (never backwards), then tick.
     * Step 3 (session refresh) is the route's job. Development and test only (Rule 35).
     * @returns {string} the new clock instant
     */
    advanceToPlanEnd(userId) {
      const m = member(userId);
      const sub = billing.subscriptionOf(m.householdId);
      if (!sub || sub.status !== 'active') throw new HttpError(409, 'no_subscription');
      if (sub.current_period_end > clock.nowIso()) clock.advanceTo(sub.current_period_end);
      provider.tick(clock.now());
      return clock.nowIso();
    },
  };
}
