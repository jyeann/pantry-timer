// Frame pieces shared by pages: notices, the account menu and the status region (design.md Rule 62;
// ux.md "Screens and states", J4.1). Text through textContent only.
import { noticeFor } from '../shared/paths.js';
import { APP } from '../shared/copy.js';

/**
 * The `notice` query key and its text, or null for a missing or unknown key (Rule 62).
 * @param {string} search location.search
 * @param {{household?: string}} [params]
 */
export function readNotice(search, params) {
  const key = new URLSearchParams(search).get('notice');
  const text = noticeFor(key, params);
  return text === null ? null : { key, text };
}

/**
 * Whether a notice is also written to the status region. Every notice is: the visible banner alone is not
 * announced to screen readers (reviews.md row 5, which restores the "You joined ..." announcement).
 * @param {string} key
 */
export function announcesNotice(key) {
  return typeof key === 'string' && key !== '';
}

/** Remove `notice` from the address bar after showing it (Rule 62). */
export function dropNoticeParam(location, history) {
  const q = new URLSearchParams(location.search);
  if (!q.has('notice')) return;
  q.delete('notice');
  const rest = q.toString();
  history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
}

/** Replace the status region text (base Rule 21). */
export function writeStatus(region, text) {
  if (region) region.textContent = text;
}

/**
 * Account menu (ux.md J4.1; Navigation and confirmation, LEAD amendment): button "Account: <name>" toggling a
 * menu of links to the four settings pages and "Sign out". Enter/Space open (native button), focus moves to the
 * first entry, Escape closes and returns focus to the button, Tab moves through the entries.
 * @param {{doc: Document, container: HTMLElement, label: string, onSignOut: () => Promise<void> | void}} options
 */
export function mountAccountMenu({ doc, container, label, onSignOut }) {
  const button = doc.createElement('button');
  button.setAttribute('type', 'button');
  button.className = 'btn-quiet';
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'account-menu');
  button.textContent = APP.accountButton(label);
  const list = doc.createElement('ul');
  list.id = 'account-menu';
  list.className = 'menu';
  list.setAttribute('role', 'menu');
  list.setAttribute('aria-label', APP.accountButton(label));
  list.hidden = true;
  const entry = (node) => {
    const li = doc.createElement('li');
    li.setAttribute('role', 'none');
    node.setAttribute('role', 'menuitem');
    li.append(node);
    list.append(li);
    return node;
  };
  const items = APP.menu.map(({ label: text, href }) => {
    const a = doc.createElement('a');
    a.href = href;
    a.className = 'btn-quiet';
    a.textContent = text;
    return entry(a);
  });
  const signOut = doc.createElement('button');
  signOut.setAttribute('type', 'button');
  signOut.className = 'btn-quiet';
  signOut.textContent = APP.signOut;
  entry(signOut);

  const setOpen = (open) => {
    list.hidden = !open;
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  button.addEventListener('click', () => {
    const open = list.hidden;
    setOpen(open);
    if (open) items[0].focus();
  });
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    setOpen(false);
    button.focus();
  });
  signOut.addEventListener('click', () => { onSignOut(); });
  container.append(button, list);
  return { close: () => setOpen(false) };
}
