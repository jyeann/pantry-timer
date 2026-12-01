// J8 import panel logic (ux.md J8; design.md Rule 79). Reads localStorage through the base parseStored.
import { parseStored, STORAGE_KEY } from '../storage.js';
import { importPlan } from '../shared/import-plan.js';
import { IMPORT } from '../shared/copy.js';

export const DISMISSED_KEY = 'pantry-timer.import-dismissed';
export const IMPORTED_KEY = 'pantry-timer.imported';

const safeGet = (storage, key) => {
  try { return storage.getItem(key); } catch { return null; }
};

/**
 * The base-app list in this browser.
 * @param {Storage} storage localStorage
 * @returns {{unreadable: boolean, items: Array<{id: number, name: string, expiry: string}>}}
 */
export function readLocalList(storage) {
  const { state, unreadable } = parseStored(safeGet(storage, STORAGE_KEY));
  return { unreadable, items: state.items };
}

/** Rule 79: offer when there is something to say and neither flag is '1' (Settings forces it). */
export function shouldOffer(storage, local, force = false) {
  if (!local.unreadable && local.items.length === 0) return false;
  if (force) return true;
  return safeGet(storage, DISMISSED_KEY) !== '1' && safeGet(storage, IMPORTED_KEY) !== '1';
}

/**
 * Texts and the items to send.
 * @param {{local: ReturnType<typeof readLocalList>, plan: 'free' | 'household', serverCount: number, household: string}} p
 * @returns {{unreadable: true, body: string} | {unreadable: false, body: string, limit: string, fit: number, button: string,
 *   items: Array<{name: string, expiry: string}>}}
 */
export function describeImport({ local, plan, serverCount, household }) {
  if (local.unreadable) return { unreadable: true, body: IMPORT.unreadable };
  const n = local.items.length;
  const { fit, items } = importPlan({ plan, serverCount, localItems: local.items });
  return {
    unreadable: false,
    body: IMPORT.body(n, household),
    limit: fit < n ? IMPORT.overLimit(serverCount, fit, n) : '',
    fit,
    button: IMPORT.importButton(fit),
    items: items.map((i) => ({ name: i.name, expiry: i.expiry })),
  };
}

/** Set a flag; storage may be blocked. */
export function setFlag(storage, key) {
  try { storage.setItem(key, '1'); } catch { /* blocked */ }
}

/** "Remove the copy in this browser" removes `pantry-timer` only (Rule 79). */
export function removeLocalCopy(storage) {
  try { storage.removeItem(STORAGE_KEY); return true; } catch { return false; }
}
