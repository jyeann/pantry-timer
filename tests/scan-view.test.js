// src/client/scan/scan-view.js: pure state -> texts, announcement, focus id, Rule S1 looks, section visibility
// (ux.md Screen /app/scan state table rows Idle, Looking up, Found, Unknown, Lookup failed, Rate limited,
// Our server down, field errors; Rule S1; design.md Rules 122, 123; ticket T11 step 7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanView, FILLED, OUTLINE } from '../src/client/scan/scan-view.js';

const D = '5449000000996';

test('the two looks are the Rule 123 classes', () => {
  assert.equal(FILLED, 'add');
  assert.equal(OUTLINE, 'btn-outline full');
});

test('Idle: nothing shown or announced, focus h1, Look up filled, camera outline, Check and add hidden', () => {
  const v = scanView({ phase: 'idle' });
  assert.equal(v.result, '');
  assert.equal(v.busy, false);
  assert.equal(v.announce, null);
  assert.equal(v.focus, 'title');
  assert.equal(v.checkOpen, false);
  assert.equal(v.lookUpClass, 'add');
  assert.equal(v.lookUpFilled, true);
  assert.equal(v.cameraClass, 'btn-outline full');
  assert.equal(v.retryShown, false);
  assert.equal(v.fieldError, null);
  assert.equal(v.buttonText, 'Start camera');
  assert.equal(v.startHidden, false);
  assert.equal(v.typedHidden, false);
  assert.equal(v.cameraHidden, false);
  assert.equal(v.alert, null);
});

test('field error: text under the field, focus Barcode number, nothing announced, Check and add hidden (Rule S1 table)', () => {
  const v = scanView({ phase: 'field_error', fieldError: 'Enter the barcode number.' });
  assert.equal(v.fieldError, 'Enter the barcode number.');
  assert.equal(v.focus, 'barcode');
  assert.equal(v.announce, null);
  assert.equal(v.checkOpen, false);
  assert.equal(v.lookUpClass, 'add');
  assert.equal(v.result, '');
});

test('Looking up: visible "Looking up <digits>...", aria-busy, never announced, focus unchanged, Check and add hidden', () => {
  const v = scanView({ phase: 'looking_up', digits: D });
  assert.equal(v.result, `Looking up ${D}...`);
  assert.equal(v.busy, true);
  assert.equal(v.announce, null);
  assert.equal(v.focus, null);
  assert.equal(v.checkOpen, false);
  assert.equal(v.lookUpFilled, true);
});

test('Found: visible and announced texts differ by the colon, focus Expiry date, Look up outline, Check and add open', () => {
  const v = scanView({ phase: 'found', digits: D, name: 'Coca-Cola Original' });
  assert.equal(v.result, 'Found: Coca-Cola Original. Check the name, then enter the expiry date.');
  assert.equal(v.announce, 'Found Coca-Cola Original. Check the name, then enter the expiry date.');
  assert.equal(v.focus, 'date');
  assert.equal(v.checkOpen, true);
  assert.equal(v.lookUpClass, 'btn-outline full');
  assert.equal(v.lookUpFilled, false);
  assert.equal(v.cameraClass, 'btn-outline full');
  assert.equal(v.retryShown, false);
  assert.equal(v.busy, false);
  assert.equal(v.barcodeLine, `Barcode: ${D}`);
});

test('Found with a duplicate: the announcement gets " It is already in your list." (J33)', () => {
  const v = scanView({ phase: 'found', digits: D, name: 'Coca-Cola Original', duplicate: true });
  assert.equal(v.announce, 'Found Coca-Cola Original. Check the name, then enter the expiry date. It is already in your list.');
  assert.equal(v.result, 'Found: Coca-Cola Original. Check the name, then enter the expiry date.');
});

test('Unknown: same text shown and announced, focus Name, no retry', () => {
  const v = scanView({ phase: 'unknown', digits: '8000000000002' });
  const text = 'No product name found for 8000000000002. Type the name, then enter the expiry date.';
  assert.equal(v.result, text);
  assert.equal(v.announce, text);
  assert.equal(v.focus, 'name');
  assert.equal(v.checkOpen, true);
  assert.equal(v.retryShown, false);
  assert.equal(v.lookUpFilled, false);
});

test('Lookup failed: text + "Try the lookup again", announced, focus Name', () => {
  const v = scanView({ phase: 'failed', digits: '5000000000012' });
  const text = 'Could not look up 5000000000012 just now. Type the name, then enter the expiry date.';
  assert.equal(v.result, text);
  assert.equal(v.announce, text);
  assert.equal(v.retryShown, true);
  assert.equal(v.focus, 'name');
  assert.equal(v.checkOpen, true);
  assert.equal(v.lookUpFilled, false);
});

test('Our server down: the failed text but no status write (the banner alert is the only announcement), focus Name', () => {
  const v = scanView({ phase: 'offline', digits: D });
  assert.equal(v.result, `Could not look up ${D} just now. Type the name, then enter the expiry date.`);
  assert.equal(v.announce, null);
  assert.equal(v.focus, 'name');
  assert.equal(v.checkOpen, true);
  assert.equal(v.retryShown, true);
});

test('Rate limited: exact text, announced, no "Try the lookup again", focus Name, no countdown', () => {
  const v = scanView({ phase: 'rate_limited', digits: D });
  const text = 'Too many lookups in a short time. Type the name, or try the lookup again in 1 minute.';
  assert.equal(v.result, text);
  assert.equal(v.announce, text);
  assert.equal(v.retryShown, false);
  assert.equal(v.focus, 'name');
  assert.equal(v.checkOpen, true);
  assert.equal(v.lookUpFilled, false);
});

test('Cancelled: Check and add hidden, Look up filled again, focus back where the code came from (J29.4)', () => {
  const typed = scanView({ phase: 'cancelled', source: 'typed' });
  assert.equal(typed.checkOpen, false);
  assert.equal(typed.lookUpClass, 'add');
  assert.equal(typed.focus, 'barcode');
  assert.equal(typed.result, '');
  assert.equal(typed.announce, null);
  assert.equal(scanView({ phase: 'cancelled', source: 'camera' }).focus, 'camera-button');
  // the camera button is hidden (no camera): fall back to the field
  assert.equal(scanView({ phase: 'cancelled', source: 'camera', cameraSupported: false }).focus, 'barcode');
});

test('Read-only answer to a lookup: read-only text, typed, camera and check sections hidden, focus h1', () => {
  const v = scanView({ phase: 'read_only' });
  assert.equal(v.readOnlyShown, true);
  assert.equal(v.typedHidden, true);
  assert.equal(v.cameraHidden, true);
  assert.equal(v.checkOpen, false);
  assert.equal(v.focus, 'title');
  assert.equal(v.announce, null);
  assert.equal(v.startHidden, true);
});

test('camera button text and visibility follow the camera, not the lookup', () => {
  assert.equal(scanView({ phase: 'idle', cameraOn: true }).buttonText, 'Stop camera');
  assert.equal(scanView({ phase: 'found', digits: D, name: 'x', cameraOn: false }).buttonText, 'Start camera');
  assert.equal(scanView({ phase: 'idle', cameraSupported: false }).startHidden, true);
  // Rule S1: the camera button is outline in every state
  for (const phase of ['idle', 'field_error', 'looking_up', 'found', 'unknown', 'failed', 'offline', 'rate_limited', 'cancelled']) {
    assert.equal(scanView({ phase, digits: D, name: 'n', fieldError: 'e' }).cameraClass, 'btn-outline full', phase);
  }
});

test('S1 invariant: Look up is filled exactly when Check and add is hidden', () => {
  for (const phase of ['idle', 'field_error', 'looking_up', 'found', 'unknown', 'failed', 'offline', 'rate_limited', 'cancelled']) {
    const v = scanView({ phase, digits: D, name: 'n', fieldError: 'e' });
    assert.equal(v.lookUpFilled, !v.checkOpen, phase);
    assert.equal(v.lookUpClass, v.checkOpen ? 'btn-outline full' : 'add', phase);
  }
});

test('an unknown phase throws (no silent default)', () => {
  assert.throws(() => scanView({ phase: 'nope' }), /unknown scan phase/);
});

// ---------- ticket T12: Check and add helpers (design.md Interfaces findDuplicate, Rule 124; ux.md J33, J34, J35, Added) ----------

import { findDuplicate, openState } from '../src/client/scan/scan-view.js';

const LIST = [
  { id: 1, name: 'Milk', expiry: '2026-12-03' },
  { id: 2, name: 'Coca-Cola Original', expiry: '2026-12-04' },
  { id: 3, name: 'coca-cola original', expiry: '2026-12-09' },
];

test('findDuplicate: trimmed, case-insensitive match via normaliseName; the first list item that matches', () => {
  assert.equal(findDuplicate(LIST, 'Coca-Cola Original'), LIST[1]);
  assert.equal(findDuplicate(LIST, '  coca-cola ORIGINAL  '), LIST[1]);
  assert.equal(findDuplicate(LIST, 'Coca-Cola Original\u0007'), LIST[1], 'controls removed as normaliseName does');
  assert.equal(findDuplicate(LIST, 'milk'), LIST[0]);
});

test('findDuplicate: no match, an empty or blank name, or a missing list give null', () => {
  assert.equal(findDuplicate(LIST, 'Cola'), null);
  assert.equal(findDuplicate(LIST, ''), null);
  assert.equal(findDuplicate(LIST, '   '), null);
  assert.equal(findDuplicate([], 'Milk'), null);
  assert.equal(findDuplicate(undefined, 'Milk'), null);
  assert.equal(findDuplicate([{ id: 9, name: '', expiry: '2026-12-01' }], ''), null);
});

test('openState: Limit reached on open at Free >= 30 or any plan >= 1,000; Read-only on open wins; else open', () => {
  assert.equal(openState({ plan: 'free', itemCount: 29, readOnly: false }), 'open');
  assert.equal(openState({ plan: 'free', itemCount: 30, readOnly: false }), 'limit_items');
  assert.equal(openState({ plan: 'free', itemCount: 31, readOnly: false }), 'limit_items');
  assert.equal(openState({ plan: 'household', itemCount: 999, readOnly: false }), 'open');
  assert.equal(openState({ plan: 'household', itemCount: 1000, readOnly: false }), 'limit_fair_use');
  assert.equal(openState({ plan: 'free', itemCount: 1000, readOnly: false }), 'limit_items');
  assert.equal(openState({ plan: 'free', itemCount: 30, readOnly: true }), 'read_only');
  assert.equal(openState({ plan: 'free', itemCount: 0, readOnly: true }), 'read_only');
});

test('Added: the ux.md announcement with the limit suffix and " Press Ctrl+Z to undo.", Check and add closed, Look up filled', () => {
  const v = scanView({ phase: 'added', name: 'Cola', phrase: '3 days left', suffix: '', source: 'typed' });
  assert.equal(v.announce, 'Added Cola, 3 days left. Press Ctrl+Z to undo.');
  assert.equal(v.checkOpen, false);
  assert.equal(v.lookUpClass, 'add');
  assert.equal(v.result, '');
  assert.equal(v.focus, 'barcode');
  assert.equal(v.alert, null);
  const w = scanView({ phase: 'added', name: 'Coca-Cola Original', phrase: '3 days left', suffix: ' You have reached 30 of 30.', source: 'typed' });
  assert.equal(w.announce, 'Added Coca-Cola Original, 3 days left. You have reached 30 of 30. Press Ctrl+Z to undo.');
});

test('Added: focus "Start camera" when the code came from the camera, else "Barcode number" (and Barcode number when no camera)', () => {
  assert.equal(scanView({ phase: 'added', name: 'A', phrase: 'p', source: 'camera' }).focus, 'camera-button');
  assert.equal(scanView({ phase: 'added', name: 'A', phrase: 'p', source: 'typed' }).focus, 'barcode');
  assert.equal(scanView({ phase: 'added', name: 'A', phrase: 'p', source: 'camera', cameraSupported: false }).focus, 'barcode');
});

test('Read-only on add: read-only text in the form message area, nothing announced, typed and camera hidden, focus h1', () => {
  const v = scanView({ phase: 'read_only_add', digits: D });
  assert.equal(v.alert, 'You can view this list. Only the owner can add while the household is on Free.');
  assert.equal(v.announce, null);
  assert.equal(v.focus, 'title');
  assert.equal(v.typedHidden, true);
  assert.equal(v.cameraHidden, true);
  assert.equal(v.startHidden, true);
  assert.equal(v.readOnlyShown, false, 'the text is in the form message area, not a second copy above');
  assert.equal(v.checkOpen, true, 'the form message area is inside Check and add');
  // AMEND review-round-2.md G8: was "the result line is left as it was" (null).
  assert.equal(v.result, '', 'review-round-2.md G8: #result is cleared');
  assert.equal(v.retryShown, false);
});

// ---------- ticket T13: camera states (ux.md state table rows Permission asked to Decoder failed, Camera stopped on
// leave; copy rows 8 to 16 and 29; design.md Rules 119 to 123) ----------

import { cameraView } from '../src/client/scan/scan-view.js';

test('cameraView: Permission asked and Decoder loading show their text, announce nothing, focus stays', () => {
  for (const [phase, text] of [
    ['permission', 'Your browser is asking to use the camera. Choose Allow to scan.'],
    ['loading', 'Getting the scanner ready...'],
  ]) {
    const v = cameraView({ phase });
    assert.equal(v.message, text);
    assert.equal(v.announce, null);
    assert.equal(v.focus, null);
    assert.equal(v.scrollPreview, false);
  }
});

test('cameraView: Scanning is announced only (no visible text), button "Stop camera", preview scrolled into view (Rule S2)', () => {
  const v = cameraView({ phase: 'scanning' });
  assert.equal(v.message, '');
  assert.equal(v.announce, 'Camera on. Point it at a barcode.');
  assert.equal(v.buttonText, 'Stop camera');
  assert.equal(v.focus, null);
  assert.equal(v.scrollPreview, true);
});

test('cameraView: Nothing read in 30 s shows and announces row 11; the camera stays on', () => {
  const v = cameraView({ phase: 'hint' });
  assert.equal(v.message, 'No barcode found yet. Move closer, add light, or type the number above.');
  assert.equal(v.announce, v.message);
  assert.equal(v.buttonText, 'Stop camera');
  assert.equal(v.focus, null);
});

test('cameraView: Camera stopped by person announces "Camera off." only, button "Start camera", focus stays', () => {
  const v = cameraView({ phase: 'stopped' });
  assert.equal(v.message, '');
  assert.equal(v.announce, 'Camera off.');
  assert.equal(v.buttonText, 'Start camera');
  assert.equal(v.focus, null);
});

test('cameraView: Denied, No camera (on click), Busy, Decoder failed: text shown and announced, focus Barcode number', () => {
  for (const [phase, text] of [
    ['denied', 'Camera access is blocked. Type the barcode number above, or allow the camera in your browser settings and press Start camera again.'],
    ['no_camera', 'No camera found. Type the barcode number above.'],
    ['busy', 'The camera could not start. It may be in use by another app. Close it and press Start camera, or type the barcode number above.'],
    ['decoder_failed', 'The scanner could not load. Type the barcode number above.'],
  ]) {
    const v = cameraView({ phase });
    assert.equal(v.message, text, phase);
    assert.equal(v.announce, text, phase);
    assert.equal(v.focus, 'barcode', phase);
    assert.equal(v.buttonText, 'Start camera');
    assert.equal(v.buttonHidden, false);
  }
});

test('cameraView: No camera at page load: text shown, not announced, button hidden, focus unchanged (stays on the h1)', () => {
  const v = cameraView({ phase: 'unsupported' });
  assert.equal(v.message, 'No camera found. Type the barcode number above.');
  assert.equal(v.announce, null);
  assert.equal(v.focus, null);
  assert.equal(v.buttonHidden, true);
});

test('cameraView: Camera stopped on leave: row 29 on return, not announced, focus unchanged, button "Start camera"', () => {
  const v = cameraView({ phase: 'returned' });
  assert.equal(v.message, 'The camera turned off when you left this page. Press Start camera to scan again.');
  assert.equal(v.announce, null);
  assert.equal(v.focus, null);
  assert.equal(v.buttonText, 'Start camera');
});

test('cameraView: a code read and the start of a press clear the message and announce nothing', () => {
  for (const phase of ['read', 'starting']) {
    const v = cameraView({ phase });
    assert.equal(v.message, '');
    assert.equal(v.announce, null);
    assert.equal(v.focus, null);
  }
  assert.throws(() => cameraView({ phase: 'nope' }), /unknown camera phase/);
});

// ---------- ticket T14: Undone and Undo failed (ux.md rows 27, 28; design.md Rule 125) ----------

test('Undone: Check and add open again with the Barcode line, announcement row 27, focus Expiry date, Add item the only filled (S1)', () => {
  const v = scanView({ phase: 'undone', digits: D, name: 'Coca-Cola Original' });
  assert.equal(v.checkOpen, true);
  assert.equal(v.barcodeLine, `Barcode: ${D}`);
  assert.equal(v.announce, 'Undone. Coca-Cola Original is not in your list.');
  assert.equal(v.focus, 'date');
  assert.equal(v.lookUpClass, OUTLINE);
  assert.equal(v.alert, null);
  assert.equal(v.undoAlert, null);
  assert.equal(v.result, '');
});

test('Undo failed: row 28 for the role=alert area, nothing announced, focus "Back to the list", Check and add stays closed', () => {
  const v = scanView({ phase: 'undo_failed', name: 'Coca-Cola Original' });
  assert.equal(v.undoAlert, 'Could not undo. Coca-Cola Original is still in your list. Remove it from the list instead.');
  assert.equal(v.announce, null);
  assert.equal(v.focus, 'back-link');
  assert.equal(v.checkOpen, false);
  assert.equal(v.lookUpClass, FILLED);
  assert.equal(v.result, null, 'the result line is left as it is');
});

// ---------- review round 1 (docs/product/pantry-timer/changes/2/review-round-1.md F1, F2, F3, F4, F9) ----------

test('F1: Looking up while Check and add is open keeps it open with the new Barcode line, aria-busy, Add item busy, Look up outline', () => {
  const v = scanView({ phase: 'looking_up', digits: D, checkOpen: true });
  assert.equal(v.checkOpen, true);
  assert.equal(v.busy, true);
  assert.equal(v.addBusy, true);
  assert.equal(v.focus, null, 'focus stays where it is');
  assert.equal(v.announce, null);
  assert.equal(v.barcodeLine, `Barcode: ${D}`);
  assert.equal(v.lookUpClass, OUTLINE, 'Rule S1: Add item stays the only filled button while the section is open');
  assert.equal(v.retryShown, false);
  assert.equal(scanView({ phase: 'looking_up', digits: D, checkOpen: true, keepRetry: true }).retryShown, true, 'never hide the focused retry');
  assert.equal(scanView({ phase: 'looking_up', digits: D }).addBusy, true);
  assert.equal(scanView({ phase: 'found', digits: D, name: 'n' }).addBusy, false);
});

test('F1: a field error while Check and add is open leaves the section, its Barcode line and retry as they are', () => {
  const v = scanView({ phase: 'field_error', fieldError: 'e', checkOpen: true });
  assert.equal(v.checkOpen, true);
  assert.equal(v.barcodeLine, null, 'left as it is');
  assert.equal(v.retryShown, null, 'left as it is');
  assert.equal(v.focus, 'barcode');
  assert.equal(v.lookUpClass, OUTLINE);
  assert.equal(v.addBusy, false);
});

test('F3: Undone with a newer lookup or form announces row 27 only and leaves everything else (result, section, focus)', () => {
  for (const checkOpen of [true, false]) {
    const v = scanView({ phase: 'undone_newer', name: 'Coca-Cola Original', checkOpen });
    assert.equal(v.announce, 'Undone. Coca-Cola Original is not in your list.');
    assert.equal(v.result, null);
    assert.equal(v.focus, null);
    assert.equal(v.checkOpen, checkOpen);
    assert.equal(v.barcodeLine, null);
    assert.equal(v.retryShown, null);
    assert.equal(v.lookUpClass, checkOpen ? OUTLINE : FILLED);
  }
});

test('F3: Undo failed leaves an open Check and add open', () => {
  const v = scanView({ phase: 'undo_failed', name: 'Coca-Cola Original', checkOpen: true });
  assert.equal(v.checkOpen, true);
  assert.equal(v.barcodeLine, null);
  assert.equal(v.retryShown, null);
  assert.equal(v.lookUpClass, OUTLINE);
});

test('F4: a late Added with a newer lookup announces Added and leaves the result line, section and focus', () => {
  const v = scanView({ phase: 'added_newer', name: 'Soup', phrase: '3 days left', suffix: '', checkOpen: true, digits: '96385074' });
  assert.equal(v.announce, 'Added Soup, 3 days left. Press Ctrl+Z to undo.');
  assert.equal(v.result, null);
  assert.equal(v.focus, null);
  assert.equal(v.checkOpen, true);
  assert.equal(v.barcodeLine, null);
});

test('F9: Read-only on add hides the form (Barcode line, Name, Expiry date, Add item, Cancel); other phases do not', () => {
  assert.equal(scanView({ phase: 'read_only_add', digits: D }).formHidden, true);
  for (const phase of ['found', 'unknown', 'failed', 'undone']) assert.equal(scanView({ phase, digits: D, name: 'n' }).formHidden, false, phase);
});

test('F2: Decoder loading with the stream on reads "Stop camera"', () => {
  assert.equal(cameraView({ phase: 'loading' }).buttonText, 'Stop camera');
  assert.equal(cameraView({ phase: 'permission' }).buttonText, 'Start camera');
});

test('F10: the error states and the 30 s hint scroll the camera message into view; others do not', () => {
  for (const phase of ['denied', 'no_camera', 'busy', 'decoder_failed', 'hint']) assert.equal(cameraView({ phase }).scrollMessage, true, phase);
  for (const phase of ['starting', 'permission', 'loading', 'scanning', 'stopped', 'read', 'unsupported', 'returned']) {
    assert.equal(cameraView({ phase }).scrollMessage, false, phase);
  }
});
