// Small view helpers for /settings/account, /settings/reminders and /reminders/off (ux.md J17 to J20;
// design.md Rules 69, 79). Text through textContent only.
import { SETTINGS } from '../shared/copy.js';

/** Rule 69 client check: an integer from 1 to 7, else null. @param {string} raw */
export function parseWindow(raw) {
  const s = String(raw).trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= 7 ? n : null;
}

/**
 * ux.md J17.1: role="switch" with the visible state word inside it; the accessible name comes from
 * aria-labelledby (label + state), so the word is read once.
 * @param {HTMLElement} button
 * @param {HTMLElement} stateEl
 * @param {boolean} on
 */
export function renderSwitch(button, stateEl, on) {
  button.setAttribute('aria-checked', on ? 'true' : 'false');
  stateEl.textContent = on ? SETTINGS.on : SETTINGS.off;
}

/** Show a one-line message in `el` (hidden when empty). */
export function showText(el, text) {
  el.textContent = text;
  el.hidden = text === '';
}

/** The unsubscribe token from /reminders/off?token=..., or ''. */
export function tokenFrom(search) {
  const t = new URLSearchParams(search).get('token');
  return typeof t === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(t) ? t : '';
}
