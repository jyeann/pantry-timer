// Pure view of the scan page's lookup states (design.md Interfaces scanView, Rules 122, 123; ux.md Screen /app/scan
// state table, Rule S1). No DOM: the page applies the result with textContent, classes, hidden and focus().
// Camera texts (rows 8 to 16, 29) stay in the page entry for now (ticket T13).
// Ticket T12 adds the Check and add helpers: findDuplicate (J33), openState (Limit / Read-only on open) and the
// Added and Read-only on add phases.
import { SCAN, ITEMS } from '../../shared/copy.js';
import { normaliseName } from '../../items.js';
import { PLANS } from '../../shared/plans.js';

/** Rule 123 / ux.md Rule S1 looks. */
export const FILLED = 'add';
export const OUTLINE = 'btn-outline full';

/**
 * @typedef {{
 *   phase: 'idle'|'field_error'|'looking_up'|'found'|'unknown'|'failed'|'offline'|'rate_limited'|'cancelled'|'read_only'
 *     |'added'|'read_only_add',
 *   digits?: string, name?: string, fieldError?: string, duplicate?: boolean, source?: 'typed'|'camera',
 *   phrase?: string, suffix?: string,
 *   cameraOn?: boolean, cameraSupported?: boolean
 * }} ScanState
 */

const OPEN = new Set(['found', 'unknown', 'failed', 'offline', 'rate_limited', 'read_only_add']);

const key = (name) => normaliseName(name).toLowerCase();

/**
 * ux.md J33.1 / design.md Interfaces: the first list item whose name equals `name` after normaliseName, ignoring case.
 * @param {Array<{id: number, name: string, expiry: string}> | undefined} items
 * @param {string} name
 * @returns {{id: number, name: string, expiry: string} | null}
 */
export function findDuplicate(items, name) {
  const k = key(name);
  if (k === '' || !Array.isArray(items)) return null;
  return items.find((i) => key(i.name) === k) ?? null;
}

/**
 * design.md Rule 124 / ux.md states "Read-only on open" and "Limit reached on open" (read-only wins: nothing can be
 * added either way, and its text names the reason that lasts).
 * @param {{plan: string, itemCount: number, readOnly: boolean}} s
 * @returns {'open' | 'read_only' | 'limit_items' | 'limit_fair_use'}
 */
export function openState({ plan, itemCount, readOnly }) {
  if (readOnly) return 'read_only';
  if (plan !== 'household' && itemCount >= PLANS.free.items) return 'limit_items';
  if (itemCount >= PLANS.household.items) return 'limit_fair_use';
  return 'open';
}

/**
 * @param {ScanState} s
 * `result` null means "leave the result line as it is".
 * @returns {{ result: string | null, busy: boolean, announce: string | null, alert: string | null, focus: string | null,
 *   checkOpen: boolean, barcodeLine: string, retryShown: boolean, fieldError: string | null, lookUpClass: string,
 *   lookUpFilled: boolean, cameraClass: string, buttonText: string, startHidden: boolean, typedHidden: boolean,
 *   cameraHidden: boolean, readOnlyShown: boolean }}
 */
export function scanView(s) {
  const digits = s.digits ?? '';
  let result = '';
  let announce = null;
  let focus = null;
  let retryShown = false;
  let fieldError = null;
  let busy = false;
  let readOnlyShown = false;
  let alert = null;
  let scanHidden = false;
  switch (s.phase) {
    case 'idle':
      focus = 'title';
      break;
    case 'field_error':
      fieldError = s.fieldError ?? '';
      focus = 'barcode';
      break;
    case 'looking_up':
      result = SCAN.lookingUp(digits); // Rule 122: never announced; #result gets aria-busy
      busy = true;
      break;
    case 'found':
      result = SCAN.foundVisible(s.name ?? '');
      announce = SCAN.foundAnnounced(s.name ?? '') + (s.duplicate ? SCAN.duplicateSuffix : '');
      focus = 'date';
      break;
    case 'unknown':
      result = SCAN.unknown(digits);
      announce = result;
      focus = 'name';
      break;
    case 'failed':
      result = SCAN.lookupFailed(digits);
      announce = result;
      retryShown = true;
      focus = 'name';
      break;
    case 'offline':
      // ux.md "Our server down": the offline banner (role=alert) is the only announcement (Rule 122).
      result = SCAN.lookupFailed(digits);
      retryShown = true;
      focus = 'name';
      break;
    case 'rate_limited':
      result = SCAN.rateLimited;
      announce = result;
      focus = 'name';
      break;
    case 'cancelled':
      focus = s.source === 'camera' && s.cameraSupported !== false ? 'camera-button' : 'barcode';
      break;
    case 'read_only':
      readOnlyShown = true;
      scanHidden = true;
      focus = 'title';
      break;
    case 'added':
      // ux.md state Added: "Added <name>, <phrase>.<limit suffix> Press Ctrl+Z to undo." (Rule 122)
      announce = ITEMS.added(s.name ?? '', s.phrase ?? '', s.suffix ?? '') + SCAN.addedUndoSuffix;
      focus = s.source === 'camera' && s.cameraSupported !== false ? 'camera-button' : 'barcode';
      break;
    case 'read_only_add':
      // ux.md state Read-only on add: the text in the form message area (role=alert), no #status write (Rule 122).
      result = null; // the result line is left as it is
      alert = ITEMS.readOnly;
      scanHidden = true;
      focus = 'title';
      break;
    default:
      throw new Error(`unknown scan phase: ${s.phase}`);
  }
  const checkOpen = OPEN.has(s.phase);
  return {
    result,
    busy,
    announce,
    alert,
    focus,
    checkOpen,
    barcodeLine: checkOpen ? SCAN.barcodeLine(digits) : '',
    retryShown,
    fieldError,
    lookUpClass: checkOpen ? OUTLINE : FILLED,
    lookUpFilled: !checkOpen,
    cameraClass: OUTLINE,
    buttonText: s.cameraOn ? SCAN.stopCamera : SCAN.startCamera,
    startHidden: scanHidden || s.cameraSupported === false,
    typedHidden: scanHidden,
    cameraHidden: scanHidden,
    readOnlyShown,
  };
}
