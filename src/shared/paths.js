// Safe redirect targets and notice keys (design.md Rules 61, 62). Pure.
import { NOTICES } from './copy.js';

const SAFE_NEXT = /^\/(app(\/scan)?|settings\/(account|household|plan|reminders)|checkout(\?session=cs_test_[A-Za-z0-9_-]{1,32})?|join\/[A-Za-z0-9_-]{1,64})$/;

/** Links an outbox message may carry, and the only ones the dev page renders as links (design.md Security notes "XSS"). */
export const OUTBOX_LINK_RE = /^\/(reset|join\/[A-Za-z0-9_-]{1,64}|reminders\/off)(\?token=[A-Za-z0-9_-]{20,64})?$/;

/** `raw` when it is an allowed path, otherwise '/app' (Rule 61). */
export function safeNextPath(raw) {
  return typeof raw === 'string' && SAFE_NEXT.test(raw) ? raw : '/app';
}

/** The fixed `notice` query keys (Rule 62). */
export const NOTICE_KEYS = Object.freeze(Object.keys(NOTICES));

/**
 * Text for a notice key, or null for unknown keys (Rule 62).
 * @param {unknown} key
 * @param {{household?: string}} [params]
 */
export function noticeFor(key, params = {}) {
  if (typeof key !== 'string' || !Object.hasOwn(NOTICES, key)) return null;
  const v = NOTICES[key];
  return typeof v === 'function' ? v(params.household ?? '') : v;
}
