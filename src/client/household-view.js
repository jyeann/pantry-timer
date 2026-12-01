// /settings/household and /join views (ux.md J10, J11, J13.3, J15.4; design.md Rules 65, 80, 86).
// Text reaches the DOM through textContent only (base Rule 20).
import { formatDate } from '../dates.js';
import { localDateOfInstant } from '../shared/zone.js';
import { extraMembersNotice, PLANS } from '../shared/plans.js';
import { spellCode } from '../shared/invites.js';
import { HOUSEHOLD } from '../shared/copy.js';
import { openAlertDialog } from './dialog.js';

const MAX = PLANS.household.members;
const TARGET_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * @param {{name: string, role: 'owner' | 'member', plan: 'free' | 'household', members: Array<{userId: number,
 *   label: string, email: string, role: string, joinedAt: string}>}} h GET /api/household
 * @param {{meId: number, timeZone: string, locale?: string}} opts
 */
export function describeHousehold(h, { meId, timeZone, locale }) {
  const isOwner = h.role === 'owner';
  const count = h.members.length;
  const members = h.members.map((m) => ({
    userId: m.userId,
    label: m.label,
    email: m.email,
    role: m.role === 'owner' ? HOUSEHOLD.owner : HOUSEHOLD.member,
    joined: HOUSEHOLD.joined(formatDate(localDateOfInstant(m.joinedAt, timeZone), locale)),
    actions: isOwner && m.userId !== meId
      ? [{ kind: 'owner', label: HOUSEHOLD.makeOwnerLabel(m.label) }, { kind: 'remove', label: HOUSEHOLD.removeLabel(m.label) }]
      : [],
  }));
  let invite = 'none';
  if (isOwner) invite = h.plan !== 'household' ? 'plan' : count >= MAX ? 'full' : 'invite';
  let leave = 'leave';
  if (count === 1) leave = 'only';
  else if (isOwner) leave = 'owner';
  return {
    name: h.name,
    heading: HOUSEHOLD.membersHeading(count, MAX),
    members,
    invite,
    leave,
    extraMembers: extraMembersNotice({ plan: h.plan, role: h.role, memberCount: count }),
  };
}

function button(doc, action, member, onAction) {
  const b = doc.createElement('button');
  b.setAttribute('type', 'button');
  b.className = 'btn-quiet';
  b.textContent = action.label;
  b.addEventListener('click', () => onAction(action.kind, member, b));
  return b;
}

function actionsFor(doc, member, onAction) {
  const div = doc.createElement('div');
  div.className = 'actions';
  div.append(...member.actions.map((a) => button(doc, a, member, onAction)));
  return div;
}

function cell(doc, tag, text) {
  const c = doc.createElement(tag);
  if (text !== undefined) c.textContent = text;
  return c;
}

/**
 * Members as a table (600 px and wider) and as cards (narrower); CSS shows one of them (ux.md J11.1).
 * @param {Document} doc
 * @param {{table: HTMLElement, cards: HTMLElement, heading: HTMLElement}} els
 * @param {ReturnType<typeof describeHousehold>} view
 * @param {(kind: 'owner' | 'remove', member: object, button: HTMLElement) => void} onAction
 */
export function renderMembers(doc, els, view, onAction) {
  els.heading.textContent = view.heading;
  const table = doc.createElement('table');
  table.className = 'members-table';
  const caption = cell(doc, 'caption', view.heading);
  caption.className = 'sr';
  const thead = doc.createElement('thead');
  const headRow = doc.createElement('tr');
  const C = HOUSEHOLD.columns;
  for (const text of [C.name, C.email, C.role, C.joined, C.actions]) {
    const th = cell(doc, 'th', text);
    th.setAttribute('scope', 'col');
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = doc.createElement('tbody');
  for (const m of view.members) {
    const tr = doc.createElement('tr');
    const name = cell(doc, 'th', m.label);
    name.setAttribute('scope', 'row');
    const actions = cell(doc, 'td');
    actions.append(actionsFor(doc, m, onAction));
    tr.append(name, cell(doc, 'td', m.email), cell(doc, 'td', m.role), cell(doc, 'td', m.joined), actions);
    tbody.append(tr);
  }
  table.append(caption, thead, tbody);
  els.table.replaceChildren(table);

  const cards = view.members.map((m) => {
    const li = doc.createElement('li');
    li.className = 'card';
    const name = cell(doc, 'p', m.label);
    name.className = 'card-name';
    const meta = [m.email, m.role, m.joined].map((t) => {
      const p = cell(doc, 'p', t);
      p.className = 'meta';
      return p;
    });
    li.append(name, ...meta);
    if (m.actions.length) li.append(actionsFor(doc, m, onAction));
    return li;
  });
  els.cards.replaceChildren(...cards);
}

/** "Invite code: ABCD-1234"; the code's accessible name spells it with spaces (Rule 65, ux.md J10.2). */
export function renderCode(doc, p, code) {
  const span = doc.createElement('span');
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', spellCode(code));
  span.className = 'code';
  span.textContent = code;
  const prefix = HOUSEHOLD.code(code).slice(0, -code.length);
  p.replaceChildren(prefix, span);
}

/**
 * Copy the field's text (ux.md J10.2): the Clipboard API first, then execCommand('copy') on the selected text.
 * On failure the field's text is left selected so the person can copy it by hand.
 * @param {{input: HTMLInputElement, clipboard?: {writeText: (t: string) => Promise<void>}, doc: {execCommand: Function}}} p
 * @returns {Promise<boolean>}
 */
export async function copyLink({ input, clipboard, doc }) {
  try {
    if (!clipboard || typeof clipboard.writeText !== 'function') throw new Error('no clipboard');
    await clipboard.writeText(input.value);
    return true;
  } catch {
    // fall through to the selection fallback
  }
  input.focus();
  input.select();
  let ok = false;
  try {
    ok = doc.execCommand('copy') === true;
  } catch {
    ok = false;
  }
  return ok;
}

/** The invite code or token from a /join/<code> path, or null (Rule 61 shape). */
export function joinTarget(pathname) {
  const m = /^\/join\/([^/]+)$/.exec(pathname);
  if (!m) return null;
  let v;
  try { v = decodeURIComponent(m[1]); } catch { return null; }
  return TARGET_RE.test(v) ? v : null;
}

/**
 * Ask before handing over ownership (ux.md Navigation and confirmation, LEAD amendment): the same alertdialog
 * pattern as "Remove <name>", "Keep" focused first, Esc = Keep.
 * @param {Document} doc
 * @param {{opener: HTMLElement, label: string, onAction: () => unknown}} options
 */
export function confirmMakeOwner(doc, { opener, label, onAction }) {
  return openAlertDialog(doc, {
    opener,
    title: HOUSEHOLD.makeOwnerTitle(label),
    text: HOUSEHOLD.makeOwnerText,
    safeLabel: HOUSEHOLD.keep,
    actionLabel: HOUSEHOLD.makeOwnerLabel(label),
    onAction,
  });
}

/** The full invite URL: the page origin plus /join/<code> (ux.md Navigation and confirmation, LEAD amendment). */
export function inviteUrl(origin, linkPath) {
  if (/^https?:\/\//.test(linkPath) || !origin) return linkPath;
  return `${origin}${linkPath}`;
}
