// Pure view of the scan page's lookup states (design.md Interfaces scanView, Rules 122, 123; ux.md Screen /app/scan
// state table, Rule S1). No DOM: the page applies the result with textContent, classes, hidden and focus().
// Camera texts (rows 8 to 16, 29) stay in the page entry for now (ticket T13).
import { SCAN } from '../../shared/copy.js';

/** Rule 123 / ux.md Rule S1 looks. */
export const FILLED = 'add';
export const OUTLINE = 'btn-outline full';

/**
 * @typedef {{
 *   phase: 'idle'|'field_error'|'looking_up'|'found'|'unknown'|'failed'|'offline'|'rate_limited'|'cancelled'|'read_only',
 *   digits?: string, name?: string, fieldError?: string, duplicate?: boolean, source?: 'typed'|'camera',
 *   cameraOn?: boolean, cameraSupported?: boolean
 * }} ScanState
 */

const OPEN = new Set(['found', 'unknown', 'failed', 'offline', 'rate_limited']);

/**
 * @param {ScanState} s
 * @returns {{ result: string, busy: boolean, announce: string | null, alert: string | null, focus: string | null,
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
      focus = 'title';
      break;
    default:
      throw new Error(`unknown scan phase: ${s.phase}`);
  }
  const checkOpen = OPEN.has(s.phase);
  const scanHidden = s.phase === 'read_only';
  return {
    result,
    busy,
    announce,
    alert: null,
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
