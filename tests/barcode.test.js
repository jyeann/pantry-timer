// src/shared/barcode.js (design.md Rule 104, Testability barcode.test.js; ux.md J25.2; ticket T3 step 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BARCODE_FORMATS, stripBarcode, barcodeProblem, checkDigitOk, lookupKey } from '../src/shared/barcode.js';

/** Every key of design.md Testability "Fixture server" plus the mismatch echo code. */
const FIXTURE_CODES = ['5449000000996', '96385074', '0737628064502', '737628064502', '8000000000002', '4000000000006',
  '5000000000012', '5000000000029', '5000000000036', '5000000000043', '5000000000050', '5000000000067',
  '5000000000074', '5000000000081', '5000000000098', '5000000000104', '4006381333931'];

test('BARCODE_FORMATS is ean_13, ean_8, upc_a', () => {
  assert.deepEqual(BARCODE_FORMATS, ['ean_13', 'ean_8', 'upc_a']);
  assert.ok(Object.isFrozen(BARCODE_FORMATS));
});

test('stripBarcode removes every space, tab, newline and hyphen; non-strings become empty', () => {
  assert.equal(stripBarcode('5 449000 000996'), '5449000000996');
  assert.equal(stripBarcode(' 5-449-000\t000\n996 '), '5449000000996');
  assert.equal(stripBarcode('--  '), '');
  assert.equal(stripBarcode('54a9'), '54a9');
  for (const v of [undefined, null, 5449000000996, {}, ['1']]) assert.equal(stripBarcode(v), '');
});

test('checkDigitOk is true for every fixture code', () => {
  for (const c of FIXTURE_CODES) assert.equal(checkDigitOk(c), true, c);
});

test('checkDigitOk is false for 5449000000997 and 8000000000003 (ux.md B1)', () => {
  assert.equal(checkDigitOk('5449000000997'), false);
  assert.equal(checkDigitOk('8000000000003'), false);
  assert.equal(checkDigitOk('96385075'), false);
  assert.equal(checkDigitOk('737628064503'), false);
});

test('barcodeProblem: empty is required', () => {
  assert.deepEqual(barcodeProblem(''), { code: 'required' });
});

test('barcodeProblem: any non-digit is digits, before length', () => {
  assert.deepEqual(barcodeProblem('54490000009a6'), { code: 'digits' });
  assert.deepEqual(barcodeProblem('a'), { code: 'digits' });
  assert.deepEqual(barcodeProblem('５４４９'), { code: 'digits' }); // full-width digits are not 0 to 9
  assert.deepEqual(barcodeProblem('1 2'), { code: 'digits' }); // barcodeProblem takes stripped input
});

test('barcodeProblem: length not 8, 12 or 13 is length with the count, before check digit', () => {
  assert.deepEqual(barcodeProblem('1234567'), { code: 'length', length: 7 });
  assert.deepEqual(barcodeProblem('1'), { code: 'length', length: 1 });
  assert.deepEqual(barcodeProblem('123456789'), { code: 'length', length: 9 });
  assert.deepEqual(barcodeProblem('12345678901234'), { code: 'length', length: 14 });
});

test('barcodeProblem: wrong check digit is check_digit; valid codes give null', () => {
  assert.deepEqual(barcodeProblem('5449000000997'), { code: 'check_digit' });
  assert.deepEqual(barcodeProblem('8000000000003'), { code: 'check_digit' });
  for (const c of ['5449000000996', '96385074', '737628064502', '0737628064502']) assert.equal(barcodeProblem(c), null, c);
});

test('barcodeProblem: non-string input is required', () => {
  assert.deepEqual(barcodeProblem(undefined), { code: 'required' });
});

test('lookupKey pads 12 digits to 13 and leaves 8 and 13 unchanged', () => {
  assert.equal(lookupKey('737628064502'), '0737628064502');
  assert.equal(lookupKey('96385074'), '96385074');
  assert.equal(lookupKey('5449000000996'), '5449000000996');
});
