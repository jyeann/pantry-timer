// Session-ended drafts (design.md Rule 78; ux.md J4.6): unsent add and edit values live in sessionStorage only.

export const DRAFTS_KEY = 'pt.drafts';

const str = (v) => (typeof v === 'string' ? v : '');

/**
 * @param {Storage | null} storage sessionStorage
 * @param {{add: {name: string, date: string} | null, edit: {id: number, name: string, date: string} | null}} drafts
 */
export function saveDrafts(storage, drafts) {
  try {
    storage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch { /* storage blocked: the values are lost, sign-in still works */ }
}

/**
 * Read and delete the drafts. Only known keys and value types are kept.
 * @param {Storage | null} storage
 * @returns {{add: {name: string, date: string} | null, edit: {id: number, name: string, date: string} | null} | null}
 */
export function takeDrafts(storage) {
  let raw;
  try {
    raw = storage.getItem(DRAFTS_KEY);
    storage.removeItem(DRAFTS_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  let v;
  try { v = JSON.parse(raw); } catch { return null; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const add = v.add && typeof v.add === 'object' ? { name: str(v.add.name), date: str(v.add.date) } : null;
  const e = v.edit;
  const edit = e && typeof e === 'object' && Number.isSafeInteger(e.id) ? { id: e.id, name: str(e.name), date: str(e.date) } : null;
  return { add, edit };
}

/** Rule 78: sign-in with the return path and the session-ended notice. */
export function sessionEndedPath(path) {
  return `/signin?next=${encodeURIComponent(path)}&notice=session-ended`;
}
