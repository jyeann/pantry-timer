// src/client/scan/barcode-field.js (design.md Rule 104 on the client; ux.md J25.2-J25.3, copy row 18; ticket T11 step 5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, el } from './fake-dom.js';
import { checkTyped, problemMessage, showBarcodeError, clearBarcodeError } from '../src/client/scan/barcode-field.js';

test('checkTyped strips spaces and hyphens, then applies the four checks in the ux.md order', () => {
  assert.deepEqual(checkTyped(''), { ok: false, digits: '', message: 'Enter the barcode number.' });
  assert.deepEqual(checkTyped('  - '), { ok: false, digits: '', message: 'Enter the barcode number.' });
  assert.equal(checkTyped('54490000009a6').message, 'Use digits 0 to 9 only.');
  assert.equal(checkTyped('1234567').message, 'A barcode number has 8, 12 or 13 digits. Yours has 7.');
  assert.equal(checkTyped('12 34-567').message, 'A barcode number has 8, 12 or 13 digits. Yours has 7.');
  assert.equal(checkTyped('5449000000997').message, 'The last digit does not match the others. Check each digit and try again.');
  // order: a letter in a too-short value is "digits", not "length"
  assert.equal(checkTyped('12a').message, 'Use digits 0 to 9 only.');
});

test('a valid number keeps the digits as typed without spaces (12 digits are NOT padded on the client, ux.md J25.4)', () => {
  assert.deepEqual(checkTyped('5 449000 000996'), { ok: true, digits: '5449000000996' });
  assert.deepEqual(checkTyped('7376-2806-4502'), { ok: true, digits: '737628064502' });
  assert.deepEqual(checkTyped('96385074'), { ok: true, digits: '96385074' });
  assert.deepEqual(checkTyped(undefined), { ok: false, digits: '', message: 'Enter the barcode number.' });
});

test('problemMessage maps a server problem to the same copy', () => {
  assert.equal(problemMessage({ code: 'length', length: 3 }), 'A barcode number has 8, 12 or 13 digits. Yours has 3.');
  assert.equal(problemMessage({ code: 'check_digit' }), 'The last digit does not match the others. Check each digit and try again.');
});

test('showBarcodeError: error under the field, aria-invalid, description = hint then error; clear undoes it', () => {
  const doc = createDocument();
  const input = el(doc, doc.body, 'input', { id: 'barcode', 'aria-describedby': 'barcode-hint' });
  el(doc, doc.body, 'p', { id: 'barcode-hint', text: 'hint' });
  const err = el(doc, doc.body, 'p', { id: 'barcode-error', hidden: true });
  showBarcodeError(doc, 'Enter the barcode number.');
  assert.equal(err.textContent, 'Enter the barcode number.');
  assert.equal(err.hidden, false);
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(input.getAttribute('aria-describedby'), 'barcode-hint barcode-error');
  showBarcodeError(doc, 'Use digits 0 to 9 only.');
  assert.equal(input.getAttribute('aria-describedby'), 'barcode-hint barcode-error');
  assert.equal(err.textContent, 'Use digits 0 to 9 only.');
  clearBarcodeError(doc);
  assert.equal(err.hidden, true);
  assert.equal(err.textContent, '');
  assert.equal(input.getAttribute('aria-invalid'), null);
  assert.equal(input.getAttribute('aria-describedby'), 'barcode-hint');
});
