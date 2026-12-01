// /checkout stub helpers (ux.md J14.2, Screens "/checkout"; design.md Rules 61, 86). Pure.
import { CHECKOUT, PLAN } from '../shared/copy.js';

const SESSION_RE = /^cs_test_[A-Za-z0-9_-]{1,32}$/;

/** The `session` query value when it is a stub checkout id (the Rule 61 pattern), otherwise null. */
export function sessionFromSearch(search) {
  const id = new URLSearchParams(search).get('session');
  return id !== null && SESSION_RE.test(id) ? id : null;
}

/** Visible text for a failed load or confirm: the owner-only note for 403, otherwise the ux.md failure text. */
export function checkoutError(r) {
  const code = r && r.body && r.body.error ? r.body.error.code : null;
  return code === 'owner_only' ? PLAN.ownerOnly : CHECKOUT.failed;
}
