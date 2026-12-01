// /checkout stub page (ux.md J14.2, J14.3, Screens "/checkout"; design.md Rules 82, 86). No card fields; the TEST MODE
// region and the line item are static text in the shell. Text through textContent only.
import { createApi } from '../api.js';
import { sessionFromSearch, checkoutError } from '../checkout-view.js';
import { CHECKOUT } from '../../shared/copy.js';

const PLAN_PAGE = '/settings/plan';

export async function createPage({ doc = document, api = createApi(), navigate = (p) => doc.location.assign(p), location = doc.location } = {}) {
  const confirm = doc.getElementById('confirm');
  const error = doc.getElementById('error');
  const sessionId = sessionFromSearch(location.search);
  const send = async (method, path) => {
    try { return await api.request(method, path); } catch { return { status: 0, body: null }; }
  };
  const fail = (r) => {
    if (r.status === 401) { navigate(`/signin?next=${encodeURIComponent(`/checkout?session=${sessionId ?? ''}`)}&notice=session-ended`); return; }
    error.textContent = checkoutError(r);
  };

  // The listener is attached before any await so a click made while the page is still loading is not lost;
  // the confirm POST waits for the CSRF token from /api/me (Rule 55).
  const mePromise = api.loadMe();
  let busy = false;
  confirm.addEventListener('click', async () => {
    if (busy || !sessionId) { if (!sessionId) error.textContent = CHECKOUT.failed; return; }
    busy = true;
    const who = await mePromise;
    if (who.status === 401) { busy = false; fail(who); return; }
    error.textContent = '';
    confirm.textContent = CHECKOUT.confirming;
    confirm.setAttribute('aria-disabled', 'true');
    const r = await send('POST', `/api/billing/checkout/${encodeURIComponent(sessionId)}/confirm`);
    if (r.status === 200) { navigate(`${PLAN_PAGE}?notice=upgraded`); return; }
    busy = false;
    confirm.textContent = CHECKOUT.confirm;
    confirm.removeAttribute('aria-disabled');
    fail(r);
  });

  const me = await mePromise;
  if (me.status === 401) { fail(me); return; }
  if (!sessionId) { error.textContent = CHECKOUT.failed; return; }
  const r = await send('GET', `/api/billing/checkout/${encodeURIComponent(sessionId)}`);
  if (r.status === 200 && r.body.status === 'completed') { navigate(PLAN_PAGE); return; }
  if (r.status !== 200) fail(r);
  else if (r.body.status === 'expired') error.textContent = CHECKOUT.failed;
}

if (typeof document !== 'undefined') createPage();
