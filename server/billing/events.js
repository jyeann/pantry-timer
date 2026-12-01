// Billing events: sign, verify and apply (design.md Rules 83, 84 with the LEAD amendment, 43, 45, 65).
// handleBillingEvent is the one code path for in-process stub events and POST /api/billing/webhook.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../http/respond.js';
import { transaction } from '../repos/tx.js';
import { createBillingRepo } from '../repos/billing.js';
import { createHouseholdRepo } from '../repos/households.js';
import { createAuditRepo } from '../repos/audit.js';
import { addMonthsUtc } from './add-months.js';

export const SIGNATURE_TOLERANCE_S = 300;
export const EVENT_TYPES = Object.freeze([
  'checkout.session.completed', 'invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted',
]);
const HEADER_RE = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/;

const hmac = (secret, t, rawBody) => createHmac('sha256', secret).update(`${t}.`).update(rawBody).digest();

/**
 * `PT-Signature` header for a raw body at `nowMs` (Rule 83).
 * @param {string} secret
 * @param {number} nowMs
 * @param {string | Buffer} rawBody
 */
export function signatureHeader(secret, nowMs, rawBody) {
  const t = Math.floor(nowMs / 1000);
  return `t=${t},v1=${hmac(secret, t, rawBody).toString('hex')}`;
}

/**
 * Rule 83: |now - t| <= 300 s and the HMAC equal by timingSafeEqual (same length first). Never throws.
 * @param {{secret: string, header: unknown, rawBody: string | Buffer, nowMs: number}} p
 */
export function verifySignature({ secret, header, rawBody, nowMs }) {
  if (typeof header !== 'string') return false;
  const m = HEADER_RE.exec(header);
  if (!m) return false;
  const t = Number(m[1]);
  if (Math.abs(nowMs / 1000 - t) > SIGNATURE_TOLERANCE_S) return false;
  const given = Buffer.from(m[2], 'hex');
  const expected = hmac(secret, t, rawBody);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** A new provider-style id, e.g. evt_..., sub_... */
export const newId = (prefix, bytes = 18) => `${prefix}_${randomBytes(bytes).toString('base64url')}`;

const isPositiveInt = (v) => Number.isSafeInteger(v) && v > 0;
const isText = (v, max = 128) => typeof v === 'string' && v.length > 0 && v.length <= max;

/** Only ids, dates and flags are stored (Data model billing_events: no PII). */
function payloadOf(event, data) {
  const keep = { created: Number.isSafeInteger(event.created) ? event.created : null };
  if (isPositiveInt(data.householdId)) keep.householdId = data.householdId;
  if (isText(data.subscriptionId)) keep.subscriptionId = data.subscriptionId;
  if (isText(data.sessionId)) keep.sessionId = data.sessionId;
  if (typeof data.cancelAtPeriodEnd === 'boolean') keep.cancelAtPeriodEnd = data.cancelAtPeriodEnd;
  return JSON.stringify(keep);
}

/**
 * @param {{db: import('node:sqlite').DatabaseSync, clock: {nowIso: () => string, nowMs: () => number}, secret: string,
 *   log: {warn: (message: string) => void}}} deps
 */
export function createBillingEvents({ db, clock, secret, log }) {
  const billing = createBillingRepo(db);
  const households = createHouseholdRepo(db);
  const audit = createAuditRepo(db);

  /** Effects by type (Rule 84). Each returns true when it changed something. */
  const effects = {
    'checkout.session.completed'(hid, data, at) {
      const session = isText(data.sessionId) ? billing.checkoutFor(data.sessionId, hid) : null;
      if (!session || session.status === 'completed') return false;
      const end = addMonthsUtc(at, 1);
      const existing = billing.subscriptionOf(hid);
      if (existing) billing.reactivateSubscription({ householdId: hid, start: at, end, nowIso: at });
      else billing.insertSubscription({ householdId: hid, start: at, end, provider: 'stub', subscriptionId: newId('sub'), nowIso: at });
      billing.setCheckoutStatus(session.id, 'completed');
      audit.write('plan.upgraded', { at, householdId: hid, targetType: 'household', targetId: hid, detail: { periodEnd: end } });
      return true;
    },
    'invoice.paid'(hid, data, at, sub) {
      if (!sub || sub.status !== 'active') return false;
      const end = addMonthsUtc(sub.current_period_end, 1);
      billing.setPeriod({ householdId: hid, start: sub.current_period_end, end, nowIso: at });
      audit.write('plan.renewed', { at, householdId: hid, targetType: 'household', targetId: hid, detail: { periodEnd: end } });
      return true;
    },
    'customer.subscription.updated'(hid, data, at, sub) {
      if (!sub || sub.status !== 'active' || typeof data.cancelAtPeriodEnd !== 'boolean') return false;
      billing.setCancelAtPeriodEnd({ householdId: hid, cancel: data.cancelAtPeriodEnd, nowIso: at });
      audit.write(data.cancelAtPeriodEnd ? 'plan.cancelled' : 'plan.resumed', { at, householdId: hid, targetType: 'household', targetId: hid });
      return true;
    },
    'customer.subscription.deleted'(hid, data, at, sub) {
      if (!sub || sub.status !== 'active') return false;
      billing.endSubscription({ householdId: hid, nowIso: at });
      const cancelled = billing.cancelLiveInvites(hid, at); // Rule 65
      audit.write('plan.ended', { at, householdId: hid, targetType: 'household', targetId: hid, detail: { invitesCancelled: cancelled } });
      return true;
    },
  };

  function apply(event, data, at) {
    if (!Object.hasOwn(effects, event.type)) return false;
    const hid = isPositiveInt(data.householdId) && billing.householdExists(data.householdId) ? data.householdId : null;
    if (hid === null) return false;
    let sub = null;
    if (event.type !== 'checkout.session.completed') {
      sub = isText(data.subscriptionId) ? billing.subscriptionFor(data.subscriptionId, hid) : null;
      if (!sub) return false;
    }
    const changed = effects[event.type](hid, data, at, sub);
    if (changed) households.bumpVersion(hid); // Rule 43
    return changed;
  }

  return {
    /**
     * Verify the raw body (before JSON.parse), dedupe by event id and apply, in ONE transaction (Rules 83, 84).
     * @param {string | Buffer} rawBody
     * @param {unknown} signature the PT-Signature header
     * @returns {{duplicate: boolean, applied: boolean}}
     */
    handleBillingEvent(rawBody, signature) {
      if (!verifySignature({ secret, header: signature, rawBody, nowMs: clock.nowMs() })) {
        log.warn('bad signature');
        throw new HttpError(400, 'bad_signature');
      }
      let event;
      try {
        event = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody);
      } catch {
        throw new HttpError(400, 'bad_json');
      }
      if (!event || typeof event !== 'object' || !isText(event.id) || !isText(event.type)) throw new HttpError(400, 'bad_json');
      const data = event.data && typeof event.data === 'object' ? event.data : {};
      return transaction(db, () => {
        const at = clock.nowIso();
        const householdId = isPositiveInt(data.householdId) && billing.householdExists(data.householdId) ? data.householdId : null;
        const fresh = billing.recordEvent({ eventId: event.id, type: event.type, householdId, nowIso: at, payload: payloadOf(event, data) });
        if (!fresh) return { duplicate: true, applied: false };
        return { duplicate: false, applied: apply(event, data, at) };
      });
    },
  };
}
