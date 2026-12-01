// Eat first for the viewer's own window (design.md Interfaces, Rule 5 changed, Rules 71 and 88). Pure.
// Wraps the frozen base statusFor (Rule 101) instead of changing it.
import { statusFor } from '../status.js';

/**
 * @param {number} days whole days from today to the expiry date
 * @param {number} windowDays integer 1 to 7
 * @returns {{days: number, phrase: string, expired: boolean, eatFirst: boolean}}
 */
export function statusForWindow(days, windowDays) {
  if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 7) throw new RangeError('windowDays must be an integer from 1 to 7');
  return { ...statusFor(days), eatFirst: days <= windowDays };
}
