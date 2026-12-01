// Plans as code constants (design.md Interfaces, Rules 66, 69, 70). Pure. Later tickets add addCheck and limitSuffix.
import { plural } from './copy.js';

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

/** Rule 70 counter line. */
export function counterText(plan, count) {
  return plan === 'household' ? `${plural(count, 'item')} (Household, up to 1,000)` : `${count} of 30 items (Free plan)`;
}
