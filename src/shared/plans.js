// Plans as code constants (design.md Interfaces, Rules 66, 68, 69, 70). Pure.
import { plural, LIMITS } from './copy.js';

export const PLANS = Object.freeze({
  free: Object.freeze({ members: 1, items: 30, reminders: false, customWindow: false }),
  household: Object.freeze({ members: 6, items: 1000, reminders: true, customWindow: true }),
});

export const FREE_WINDOW = 3;

/**
 * Rule 66: household while a subscription is active and either not cancelling or still inside its period.
 * @param {{status: string, cancelAtPeriodEnd: boolean, currentPeriodEnd: string} | null} sub
 * @param {string} nowIso
 * @returns {'free' | 'household'}
 */
export function effectivePlan(sub, nowIso) {
  if (!sub || sub.status !== 'active') return 'free';
  if (!sub.cancelAtPeriodEnd || nowIso < sub.currentPeriodEnd) return 'household';
  return 'free';
}

/** Rule 69: the stored Eat-first days on Household, 3 on Free. */
export function effectiveWindow(plan, stored) {
  return plan === 'household' ? stored : FREE_WINDOW;
}

/**
 * Rule 67: may `adding` items join `count` live items on `plan`?
 * @param {{plan: 'free' | 'household', count: number, adding: number}} p
 * @returns {{ok: true} | {ok: false, code: 'limit_items' | 'limit_fair_use', room: number}}
 */
export function addCheck({ plan, count, adding }) {
  const limit = PLANS[plan].items;
  if (count + adding <= limit) return { ok: true };
  return { ok: false, code: plan === 'household' ? 'limit_fair_use' : 'limit_items', room: Math.max(0, limit - count) };
}

/** Rules 70, 72: the add announcement suffix for the count after the add; '' when none applies. */
export function limitSuffix(plan, countAfterAdd) {
  if (plan !== 'free') return '';
  if (countAfterAdd === PLANS.free.items) return ' You have reached 30 of 30.';
  if (countAfterAdd >= 25 && countAfterAdd < PLANS.free.items) return ` ${PLANS.free.items - countAfterAdd} left on Free.`;
  return '';
}

/** Rule 70 counter line. */
export function counterText(plan, count) {
  return plan === 'household' ? `${plural(count, 'item')} (Household, up to 1,000)` : `${count} of 30 items (Free plan)`;
}

/** Rule 70: the visible list warning. Free: countdown from 25 to 30, the over-limit text above 30; otherwise ''. */
export function limitWarning(plan, count) {
  if (plan !== 'free' || count < 25) return '';
  const limit = PLANS.free.items;
  return count > limit ? LIMITS.over(count) : LIMITS.warning(limit - count);
}

/** ux.md J15.4: the owner's note while a Free household still has extra (read-only, Rule 68) members. */
export function extraMembersNotice({ plan, role, memberCount }) {
  return plan === 'free' && role === 'owner' && Number.isInteger(memberCount) && memberCount > PLANS.free.members ? LIMITS.extraMembers : '';
}
