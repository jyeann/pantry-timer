// subscriptions, checkout_sessions, billing_events and the plan-end invite cancel (design.md Data model,
// Rules 65, 82, 84, 85). Constant prepared statements only (Rule 95).

const SUB_BY_HOUSEHOLD = 'SELECT * FROM subscriptions WHERE household_id = ?';
const SUB_BY_PROVIDER_ID = 'SELECT * FROM subscriptions WHERE provider_subscription_id = ? AND household_id = ?';
const SUB_HOUSEHOLD_OF = 'SELECT household_id FROM subscriptions WHERE provider_subscription_id = ?';
const SUBS_DUE = "SELECT household_id, provider_subscription_id, cancel_at_period_end FROM subscriptions WHERE status = 'active' AND current_period_end <= ? ORDER BY current_period_end, household_id";
const SUB_INSERT = "INSERT INTO subscriptions (household_id, plan, status, cancel_at_period_end, current_period_start, current_period_end, provider, provider_subscription_id, updated_at) VALUES (?, 'household', 'active', 0, ?, ?, ?, ?, ?)";
const SUB_REACTIVATE = "UPDATE subscriptions SET status = 'active', cancel_at_period_end = 0, current_period_start = ?, current_period_end = ?, updated_at = ? WHERE household_id = ?";
const SUB_SET_PERIOD = 'UPDATE subscriptions SET current_period_start = ?, current_period_end = ?, updated_at = ? WHERE household_id = ?';
const SUB_SET_CANCEL = 'UPDATE subscriptions SET cancel_at_period_end = ?, updated_at = ? WHERE household_id = ?';
const SUB_END = "UPDATE subscriptions SET status = 'ended', updated_at = ? WHERE household_id = ?";

const CS_BY_KEY = 'SELECT * FROM checkout_sessions WHERE household_id = ? AND idempotency_key = ?';
const CS_BY_ID = 'SELECT * FROM checkout_sessions WHERE id = ?';
const CS_FOR_HOUSEHOLD = 'SELECT * FROM checkout_sessions WHERE id = ? AND household_id = ?';
const CS_INSERT = "INSERT INTO checkout_sessions (id, household_id, created_by_user_id, plan, amount_cents, currency, status, idempotency_key, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)";
const CS_SET_STATUS = 'UPDATE checkout_sessions SET status = ? WHERE id = ?';

const EVENT_INSERT = 'INSERT OR IGNORE INTO billing_events (event_id, type, household_id, received_at, payload) VALUES (?, ?, ?, ?, ?)';
const HOUSEHOLD_EXISTS = 'SELECT 1 AS ok FROM households WHERE id = ?';

// Rule 65: every live invite and link of the household. Run 4b adds invite creation; with no rows this changes nothing.
const INVITES_CANCEL = 'UPDATE invites SET cancelled_at = ? WHERE household_id = ? AND cancelled_at IS NULL AND used_at IS NULL';

/**
 * @typedef {{household_id: number, plan: string, status: 'active' | 'ended', cancel_at_period_end: number,
 *   current_period_start: string, current_period_end: string, provider: string, provider_subscription_id: string,
 *   updated_at: string}} SubscriptionRow
 */

/** The shape effectivePlan expects (src/shared/plans.js, Rule 66). */
export function toSubscription(row) {
  return row ? { status: row.status, cancelAtPeriodEnd: row.cancel_at_period_end === 1, currentPeriodEnd: row.current_period_end } : null;
}

/** @param {import('node:sqlite').DatabaseSync} db */
export function createBillingRepo(db) {
  const s = {
    subByHousehold: db.prepare(SUB_BY_HOUSEHOLD),
    subByProviderId: db.prepare(SUB_BY_PROVIDER_ID),
    subHouseholdOf: db.prepare(SUB_HOUSEHOLD_OF),
    subsDue: db.prepare(SUBS_DUE),
    subInsert: db.prepare(SUB_INSERT),
    subReactivate: db.prepare(SUB_REACTIVATE),
    subSetPeriod: db.prepare(SUB_SET_PERIOD),
    subSetCancel: db.prepare(SUB_SET_CANCEL),
    subEnd: db.prepare(SUB_END),
    csByKey: db.prepare(CS_BY_KEY),
    csById: db.prepare(CS_BY_ID),
    csForHousehold: db.prepare(CS_FOR_HOUSEHOLD),
    csInsert: db.prepare(CS_INSERT),
    csSetStatus: db.prepare(CS_SET_STATUS),
    eventInsert: db.prepare(EVENT_INSERT),
    householdExists: db.prepare(HOUSEHOLD_EXISTS),
    invitesCancel: db.prepare(INVITES_CANCEL),
  };
  return {
    /** @returns {SubscriptionRow | null} */
    subscriptionOf: (householdId) => s.subByHousehold.get(householdId) ?? null,
    /** A subscription by provider id, only when it belongs to the household (Rule 84 LEAD amendment). */
    subscriptionFor: (subscriptionId, householdId) => s.subByProviderId.get(subscriptionId, householdId) ?? null,
    householdOfSubscription: (subscriptionId) => s.subHouseholdOf.get(subscriptionId)?.household_id ?? null,
    /** Active subscriptions whose period has ended at `nowIso` (Rule 85). */
    dueSubscriptions: (nowIso) => s.subsDue.all(nowIso),
    insertSubscription({ householdId, start, end, provider, subscriptionId, nowIso }) {
      s.subInsert.run(householdId, start, end, provider, subscriptionId, nowIso);
    },
    reactivateSubscription({ householdId, start, end, nowIso }) { s.subReactivate.run(start, end, nowIso, householdId); },
    setPeriod({ householdId, start, end, nowIso }) { s.subSetPeriod.run(start, end, nowIso, householdId); },
    setCancelAtPeriodEnd({ householdId, cancel, nowIso }) { s.subSetCancel.run(cancel ? 1 : 0, nowIso, householdId); },
    endSubscription({ householdId, nowIso }) { s.subEnd.run(nowIso, householdId); },

    checkoutByKey: (householdId, key) => s.csByKey.get(householdId, key) ?? null,
    checkoutById: (id) => s.csById.get(id) ?? null,
    /** A checkout session of this household only; foreign and unknown ids look the same (Rule 41). */
    checkoutFor: (id, householdId) => s.csForHousehold.get(id, householdId) ?? null,
    insertCheckout({ id, householdId, userId, plan, amountCents, currency, key, nowIso, expiresAt }) {
      s.csInsert.run(id, householdId, userId, plan, amountCents, currency, key, nowIso, expiresAt);
    },
    setCheckoutStatus: (id, status) => { s.csSetStatus.run(status, id); },

    /** @returns {boolean} false when the event id was stored before (duplicate, Rule 84) */
    recordEvent({ eventId, type, householdId, nowIso, payload }) {
      return Number(s.eventInsert.run(eventId, type, householdId, nowIso, payload).changes) === 1;
    },
    householdExists: (id) => Boolean(s.householdExists.get(id)),
    /** @returns {number} invites cancelled */
    cancelLiveInvites: (householdId, nowIso) => Number(s.invitesCancel.run(nowIso, householdId).changes),
  };
}
