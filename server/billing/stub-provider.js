// In-process stub payment provider (design.md Rules 81, 82, 85; Billing stub summary). Nothing is charged.
// Every state change becomes a signed provider event delivered to handleBillingEvent, the webhook's code path.
import { HttpError } from '../http/respond.js';
import { toIso } from '../clock.js';
import { createBillingRepo } from '../repos/billing.js';
import { signatureHeader, newId } from './events.js';

export const PRICE_CENTS = 300;
export const CURRENCY = 'USD';
const SESSION_MS = 24 * 60 * 60 * 1000;
/** A safety bound for catching up after a long clock jump; one renewal per missed period. */
const MAX_RENEWALS_PER_TICK = 120;

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string, nowMs: () => number}, secret: string,
 *   deliver: (rawBody: string, signature: string) => unknown}} deps deliver = handleBillingEvent
 */
export function createStubProvider({ db, clock, secret, deliver }) {
  const billing = createBillingRepo(db);

  function emit(type, data) {
    const raw = JSON.stringify({ id: newId('evt'), type, created: Math.floor(clock.nowMs() / 1000), data });
    deliver(raw, signatureHeader(secret, clock.nowMs(), raw));
  }

  function emitForSubscription(type, subscriptionId, extra = {}) {
    const householdId = billing.householdOfSubscription(subscriptionId);
    if (householdId === null) return;
    emit(type, { householdId, subscriptionId, ...extra });
  }

  return {
    /** Rule 82: (household, key) is unique; a repeat returns the stored session. */
    createCheckoutSession({ householdId, plan, idempotencyKey, userId }) {
      let row = billing.checkoutByKey(householdId, idempotencyKey);
      if (!row) {
        const id = newId('cs_test');
        const now = clock.nowMs();
        billing.insertCheckout({
          id, householdId, userId, plan, amountCents: PRICE_CENTS, currency: CURRENCY, key: idempotencyKey,
          nowIso: toIso(now), expiresAt: toIso(now + SESSION_MS),
        });
        row = billing.checkoutById(id);
      }
      return { sessionId: row.id, url: `/checkout?session=${row.id}` };
    },

    /** Stub only. A completed session emits nothing again; an expired one is 410 checkout_failed (Rule 82). */
    confirmTestCheckout(sessionId) {
      const row = billing.checkoutById(sessionId);
      if (!row) throw new HttpError(404, 'not_found');
      if (row.status === 'completed') return { emitted: false };
      if (row.status === 'expired' || row.expires_at <= clock.nowIso()) {
        billing.setCheckoutStatus(row.id, 'expired');
        throw new HttpError(410, 'checkout_failed');
      }
      emit('checkout.session.completed', { householdId: row.household_id, sessionId: row.id });
      return { emitted: true };
    },

    cancelAtPeriodEnd(subscriptionId) {
      emitForSubscription('customer.subscription.updated', subscriptionId, { cancelAtPeriodEnd: true });
    },

    resume(subscriptionId) {
      emitForSubscription('customer.subscription.updated', subscriptionId, { cancelAtPeriodEnd: false });
    },

    cancelImmediately(subscriptionId) {
      emitForSubscription('customer.subscription.deleted', subscriptionId);
    },

    /**
     * Rule 85: each active subscription whose period has ended gets customer.subscription.deleted when cancelling,
     * otherwise invoice.paid, repeated until its period end is after `now`.
     * @param {Date} now
     * @returns {number} events emitted
     */
    tick(now) {
      const nowIso = toIso(now);
      let emitted = 0;
      for (let round = 0; round < MAX_RENEWALS_PER_TICK; round += 1) {
        const due = billing.dueSubscriptions(nowIso);
        if (due.length === 0) break;
        for (const sub of due) {
          const data = { householdId: sub.household_id, subscriptionId: sub.provider_subscription_id };
          emit(sub.cancel_at_period_end === 1 ? 'customer.subscription.deleted' : 'invoice.paid', data);
          emitted += 1;
        }
      }
      return emitted;
    },
  };
}
