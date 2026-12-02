// Pure view of the scan page's lookup states (design.md Interfaces scanView, Rules 122, 123; ux.md Screen /app/scan
// state table, Rule S1). No DOM: the page applies the result with textContent, classes, hidden and focus().
// Ticket T12 adds the Check and add helpers: findDuplicate (J33), openState (Limit / Read-only on open) and the
// Added and Read-only on add phases. Ticket T13 adds cameraView (camera rows 8 to 16 and 29); ticket T14 the Undone
// and Undo failed phases (rows 27, 28; design.md Rule 125).
import { SCAN, ITEMS } from '../../shared/copy.js';
import { normaliseName } from '../../items.js';
import { PLANS } from '../../shared/plans.js';

/** Rule 123 / ux.md Rule S1 looks. */
export const FILLED = 'add';
export const OUTLINE = 'btn-outline full';

/**
 * @typedef {{
 *   phase: 'idle'|'field_error'|'looking_up'|'found'|'unknown'|'failed'|'offline'|'rate_limited'|'cancelled'|'read_only'
 *     |'added'|'read_only_add'|'undone'|'undo_failed'|'undone_newer'|'added_newer',
 *   digits?: string, name?: string, fieldError?: string, duplicate?: boolean, source?: 'typed'|'camera',
 *   phrase?: string, suffix?: string,
 *   cameraOn?: boolean, cameraSupported?: boolean,
 *   checkOpen?: boolean, keepRetry?: boolean
 * }} ScanState
 * checkOpen: "Check and add" is open right now (review-round-1.md F1, F3, F4: some phases leave it as it is).
 * keepRetry: Looking up started from a shown "Try the lookup again" (F1: never hide the focused element).
 */

const OPEN = new Set(['found', 'unknown', 'failed', 'offline', 'rate_limited', 'read_only_add', 'undone']);
/**
 * review-round-1.md F1, F3, F4: phases that leave an open "Check and add" open (and a closed one closed). Looking up
 * gets a fresh Barcode line; the others leave the line and the retry button as they are.
 */
const KEEPS_CHECK = new Set(['looking_up', 'field_error', 'undo_failed', 'undone_newer', 'added_newer']);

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
 * `undoAlert` is the Undo failed text for the role=alert line after the toast (null: leave it as it is).
 * `barcodeLine` and `retryShown` null mean "leave as it is" (review-round-1.md F1). `addBusy`: "Add item" is
 * aria-disabled while a lookup runs (F1). `formHidden`: Read-only on add hides the form but its alert (F9).
 * @returns {{ result: string | null, busy: boolean, announce: string | null, alert: string | null,
 *   undoAlert: string | null, focus: string | null,
 *   checkOpen: boolean, barcodeLine: string | null, retryShown: boolean | null, fieldError: string | null,
 *   addBusy: boolean, formHidden: boolean, lookUpClass: string,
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
  let undoAlert = null;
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
      result = ''; // review-round-2.md G8: the result line is cleared
      alert = ITEMS.readOnly;
      scanHidden = true;
      focus = 'title';
      break;
    case 'undone':
      // ux.md state Undone: toast gone, "Check and add" shown again with the same Name and date (the page refills them).
      announce = SCAN.undone(s.name ?? '');
      focus = 'date';
      break;
    case 'undone_newer':
      // review-round-1.md F3: a newer lookup runs or a newer Check and add is open: announce only, touch nothing else.
      result = null;
      announce = SCAN.undone(s.name ?? '');
      break;
    case 'added_newer':
      // review-round-1.md F4: a late Add answer after a newer lookup started: announce Added, leave that lookup alone.
      result = null;
      announce = ITEMS.added(s.name ?? '', s.phrase ?? '', s.suffix ?? '') + SCAN.addedUndoSuffix;
      break;
    case 'undo_failed':
      // ux.md state Undo failed: role=alert (Rule 122: no #status write), focus "Back to the list".
      result = null;
      undoAlert = SCAN.undoFailed(s.name ?? '');
      focus = 'back-link';
      break;
    default:
      throw new Error(`unknown scan phase: ${s.phase}`);
  }
  const keeps = KEEPS_CHECK.has(s.phase);
  const checkOpen = keeps ? s.checkOpen === true : OPEN.has(s.phase);
  let barcodeLine = checkOpen ? SCAN.barcodeLine(digits) : '';
  if (keeps && s.phase !== 'looking_up') {
    barcodeLine = null;
    retryShown = null;
  }
  if (s.phase === 'looking_up' && checkOpen) retryShown = s.keepRetry === true;
  return {
    result,
    busy,
    announce,
    alert,
    undoAlert,
    focus,
    checkOpen,
    barcodeLine,
    retryShown,
    fieldError,
    addBusy: s.phase === 'looking_up',
    formHidden: s.phase === 'read_only_add',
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

/**
 * @typedef {'starting'|'permission'|'loading'|'scanning'|'hint'|'stopped'|'read'|'denied'|'no_camera'|'busy'
 *   |'decoder_failed'|'unsupported'|'returned'} CameraPhase
 */

const CAMERA_PROBLEM = Object.freeze({
  denied: SCAN.denied,
  no_camera: SCAN.noCamera,
  busy: SCAN.busy,
  decoder_failed: SCAN.decoderFailed,
});

/**
 * ux.md state table, camera rows (Permission asked to Decoder failed, Camera stopped on leave); design.md Rules 119 to
 * 123. Pure: the page writes `message` to #camera-msg, `announce` to #status, `buttonText` to the camera button,
 * hides the button on `buttonHidden`, focuses `focus` (an id) and scrolls the preview on `scrollPreview` (Rule S2).
 * @param {{phase: CameraPhase}} s
 * @returns {{message: string, announce: string | null, focus: string | null, buttonText: string,
 *   buttonHidden: boolean, scrollPreview: boolean, scrollMessage: boolean}}
 * `scrollMessage`: bring #camera-msg into view when it is below the viewport, without moving focus (review-round-1.md F10).
 */
export function cameraView({ phase }) {
  let message = '';
  let announce = null;
  let focus = null;
  let on = false;
  let buttonHidden = false;
  let scrollPreview = false;
  let scrollMessage = false;
  switch (phase) {
    case 'starting': // a press: the old message goes; the browser may not ask at all (granted)
    case 'read': // Code read: the camera stops; the result line takes over
      break;
    case 'permission':
      message = SCAN.permissionAsked; // row 8, not announced
      break;
    case 'loading':
      message = SCAN.decoderLoading; // row 9, not announced
      on = true; // review-round-1.md F2: the stream is on, so the button already reads "Stop camera" and stops it
      break;
    case 'scanning':
      announce = SCAN.scanning; // row 10: announced only (Owner answer 1, ux.md open question 11)
      on = true;
      scrollPreview = true; // Rule S2
      break;
    case 'hint':
      message = SCAN.nothingRead; // row 11: shown and announced once; the camera keeps running
      announce = message;
      on = true;
      scrollMessage = true; // review-round-1.md F10
      break;
    case 'stopped':
      announce = SCAN.stopped; // row 12
      break;
    case 'denied':
    case 'no_camera':
    case 'busy':
    case 'decoder_failed':
      message = CAMERA_PROBLEM[phase]; // rows 13 to 16 (ux.md J28)
      announce = message;
      focus = 'barcode';
      scrollMessage = true; // review-round-1.md F10: into view if below the viewport, focus not moved
      break;
    case 'unsupported':
      message = SCAN.noCamera; // No camera at page load: not announced, focus stays on the h1
      buttonHidden = true;
      break;
    case 'returned':
      message = SCAN.cameraOffOnReturn; // row 29 (Rule 120): not announced, never restarts the camera
      break;
    default:
      throw new Error(`unknown camera phase: ${phase}`);
  }
  return { message, announce, focus, buttonText: on ? SCAN.stopCamera : SCAN.startCamera, buttonHidden, scrollPreview, scrollMessage };
}
