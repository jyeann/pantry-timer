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
