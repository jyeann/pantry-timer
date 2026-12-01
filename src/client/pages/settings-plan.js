// /settings/plan (ux.md J14.1, J14.3, J15.1 to J15.4; design.md Rules 62, 66, 86). Text through textContent only.
import { createApi } from '../api.js';
import { readNotice, dropNoticeParam, writeStatus, mountAccountMenu } from '../frame.js';
import { describePlan, renderPlan, newIdempotencyKey } from '../plan-view.js';
import { openAlertDialog } from '../dialog.js';
import { memberLabel } from '../../shared/people.js';
import { PLAN, errorMessage } from '../../shared/copy.js';

const SELF = '/settings/plan';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  location = doc.location,
  history = globalThis.history,
  crypto = globalThis.crypto,
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const els = { current: $('current'), actions: $('actions'), note: $('note'), extra: $('extra') };
  const error = $('error');
  const status = $('status');
  const announce = (text) => writeStatus(status, text);

  const me = await api.loadMe();
  if (me.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}`); return; }
  if (me.status !== 200) { error.textContent = errorMessage('server_error'); return; }
  const { user, household } = me.body;
  if (!household) { navigate('/no-household'); return; }

  let memberCount;
  let billing = null;
  let buttons = {};

  const failed = (r) => {
    if (r.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}&notice=session-ended`); return; }
    error.textContent = errorMessage(r.body && r.body.error ? r.body.error.code : 'server_error');
  };
  const send = async (method, path, body, headers) => {
    try { return await api.request(method, path, body, headers); } catch { return { status: 0, body: null }; }
  };

  function draw() {
    const view = describePlan(billing, { timeZone, memberCount });
    buttons = renderPlan(doc, els, view);
    if (buttons.upgrade) buttons.upgrade.addEventListener('click', onUpgrade);
    if (buttons.resume) buttons.resume.addEventListener('click', onResume);
    if (buttons.cancel) {
      const opener = buttons.cancel;
      opener.addEventListener('click', () => openAlertDialog(doc, {
        opener,
        title: PLAN.dialogTitle,
        text: PLAN.dialogText(view.endDate),
        safeLabel: PLAN.keep,
        actionLabel: PLAN.confirmCancel,
        onAction: onCancel,
      }));
    }
    return view;
  }

  async function onUpgrade() {
    error.textContent = '';
    const r = await send('POST', '/api/billing/checkout', { plan: 'household' }, { 'Idempotency-Key': newIdempotencyKey(crypto) });
    if (r.status === 201 && r.body && typeof r.body.url === 'string' && r.body.url.startsWith('/checkout?session=')) navigate(r.body.url);
    else failed(r);
  }

  async function change(path, focusKey) {
    error.textContent = '';
    const r = await send('POST', path);
    if (r.status !== 200) { failed(r); return; }
    billing = r.body;
    draw();
    // The new state line is visible; focus moves to the next action (no status-region echo of the same text).
    (buttons[focusKey] ?? $('title')).focus();
  }
  const onCancel = () => change('/api/billing/cancel', 'resume');
  const onResume = () => change('/api/billing/resume', 'cancel');

  const loaded = await send('GET', '/api/billing');
  if (loaded.status !== 200) { failed(loaded); return; }
  billing = loaded.body;
  draw();

  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      await send('DELETE', '/api/session');
      navigate('/signin?notice=signed-out');
    },
  });

  const notice = readNotice(location.search, { household: household.name });
  if (notice) {
    const banner = $('notice');
    $('notice-text').textContent = notice.text;
    banner.hidden = false;
    $('notice-close').addEventListener('click', () => { banner.hidden = true; $('title').focus(); });
    announce(notice.text);
    dropNoticeParam(location, history);
  }

  // ux.md J15.4: the member count comes from GET /api/household (households ticket); unknown means no note.
  if (billing.canManage && billing.plan === 'free') {
    const h = await send('GET', '/api/household');
    if (h.status === 200 && h.body && Array.isArray(h.body.members)) {
      memberCount = h.body.members.length;
      draw();
    }
  }
}

createPage();
