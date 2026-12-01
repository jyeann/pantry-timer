// /settings/plan view (ux.md J14.1, J14.3, J15.1 to J15.4; design.md Rules 66, 86). Text through textContent only.
import { formatDate } from '../dates.js';
import { localDateOfInstant } from '../shared/zone.js';
import { extraMembersNotice } from '../shared/plans.js';
import { PLAN } from '../shared/copy.js';

/** Rule 86: an instant shown as formatDate(localDateOfInstant(iso, browserZone)). */
export function planDate(iso, { timeZone, locale }) {
  return formatDate(localDateOfInstant(iso, timeZone), locale);
}

/**
 * @param {{plan: 'free' | 'household', status: 'free' | 'active' | 'cancelling', renewsOn: string | null,
 *   endsOn: string | null, canManage: boolean}} billing GET /api/billing
 * @param {{timeZone: string, locale?: string, memberCount?: number}} opts memberCount from GET /api/household when known
 * @returns {{line: string, testMode: boolean, actions: Array<'upgrade' | 'cancel' | 'resume'>, note: string,
 *   extraMembers: string, endDate: string | null}}
 */
export function describePlan(billing, { timeZone, locale, memberCount } = {}) {
  const fmt = (iso) => planDate(iso, { timeZone, locale });
  let line = PLAN.currentFree;
  let action = 'upgrade';
  let endDate = null;
  if (billing.status === 'active') {
    endDate = fmt(billing.renewsOn);
    line = PLAN.currentHousehold(endDate);
    action = 'cancel';
  } else if (billing.status === 'cancelling') {
    endDate = fmt(billing.endsOn);
    line = PLAN.cancelling(endDate);
    action = 'resume';
  }
  return {
    line,
    testMode: billing.status !== 'free',
    actions: billing.canManage ? [action] : [],
    note: billing.canManage ? '' : PLAN.ownerOnly,
    extraMembers: extraMembersNotice({ plan: billing.plan, role: billing.canManage ? 'owner' : 'member', memberCount }),
    endDate,
  };
}

const LABELS = Object.freeze({ upgrade: PLAN.upgrade, cancel: PLAN.cancel, resume: PLAN.resume });

/**
 * @param {Document} doc
 * @param {{current: HTMLElement, actions: HTMLElement, note: HTMLElement, extra: HTMLElement}} els
 * @param {ReturnType<typeof describePlan>} view
 * @returns {Partial<Record<'upgrade' | 'cancel' | 'resume', HTMLButtonElement>>}
 */
export function renderPlan(doc, els, view) {
  // The state line sits in its own element so it reads (and is found) without the "(test mode)" tag.
  const text = doc.createElement('span');
  text.textContent = view.line;
  els.current.replaceChildren(text);
  if (view.testMode) {
    const tag = doc.createElement('span');
    tag.textContent = PLAN.testMode;
    els.current.append(' ', tag);
  }
  const buttons = {};
  const nodes = view.actions.map((a) => {
    const b = doc.createElement('button');
    b.setAttribute('type', 'button');
    b.className = a === 'cancel' ? 'btn-quiet' : 'btn';
    b.textContent = LABELS[a];
    buttons[a] = b;
    return b;
  });
  els.actions.replaceChildren(...nodes);
  els.note.textContent = view.note;
  els.note.hidden = view.note === '';
  els.extra.textContent = view.extraMembers;
  els.extra.hidden = view.extraMembers === '';
  return buttons;
}

/** Idempotency-Key for POST /api/billing/checkout (36 characters of [0-9a-f-]). */
export function newIdempotencyKey(crypto = globalThis.crypto) {
  return crypto.randomUUID();
}
