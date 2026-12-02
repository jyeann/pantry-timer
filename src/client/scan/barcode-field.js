// Typed barcode number: checks and field errors (design.md Rule 104 on the client, Rule 80 field-error rules;
// ux.md J25.2-J25.3, copy rows 17 and 18). The checks are src/shared/barcode.js, the same code the server runs.
import { stripBarcode, barcodeProblem } from '../../shared/barcode.js';
import { fieldMessage } from '../../shared/copy.js';
import { setFieldError, clearFieldErrors } from '../forms.js';

/**
 * ux.md row 18 text for a barcodeProblem result (N = digits after stripping).
 * @param {{code: string, length?: number}} problem
 */
export function problemMessage(problem) {
  return fieldMessage('barcode', problem.code, problem.code === 'length' ? { length: problem.length } : undefined);
}

/**
 * Remove spaces and hyphens, then the four checks in order; the first failure wins.
 * @param {unknown} raw the field value
 * @returns {{ok: true, digits: string} | {ok: false, digits: string, message: string}}
 */
export function checkTyped(raw) {
  const digits = stripBarcode(raw);
  const problem = barcodeProblem(digits);
  if (problem) return { ok: false, digits, message: problemMessage(problem) };
  return { ok: true, digits };
}

/** Error under "Barcode number": aria-invalid, description = hint + error (forms.js, ux.md J25.3). */
export function showBarcodeError(doc, message) {
  setFieldError(doc, 'barcode', message);
}

/** Hide the error and drop it from the description (ux.md J25.3 "clears on the next successful Look up"). */
export function clearBarcodeError(doc) {
  clearFieldErrors(doc, ['barcode']);
}
