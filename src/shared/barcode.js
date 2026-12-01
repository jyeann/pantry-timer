// Barcode number checks (design.md Rule 104; ux.md J25.2). Pure; used unchanged by the browser and the server.

/** Formats asked of a detector (ux.md J26.3). */
export const BARCODE_FORMATS = Object.freeze(['ean_13', 'ean_8', 'upc_a']);

const VALID_LENGTHS = new Set([8, 12, 13]);

/**
 * Remove every space and hyphen (any whitespace, as /\s/); a non-string becomes ''.
 * @param {unknown} raw
 * @returns {string}
 */
export function stripBarcode(raw) {
  return typeof raw === 'string' ? raw.replace(/[\s-]/g, '') : '';
}

/**
 * GTIN check digit: weights 3,1,3,... from the digit left of the check digit; check = (10 - sum mod 10) mod 10.
 * @param {string} digits only 0 to 9
 */
export function checkDigitOk(digits) {
  if (typeof digits !== 'string' || !/^[0-9]{2,}$/.test(digits)) return false;
  let sum = 0;
  for (let i = digits.length - 2, w = 3; i >= 0; i -= 1, w = 4 - w) sum += Number(digits[i]) * w;
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/**
 * The first failing check, in the Rule 104 order, or null for a valid number. Takes the stripped value.
 * @param {unknown} digits
 * @returns {null | {code: 'required'} | {code: 'digits'} | {code: 'length', length: number} | {code: 'check_digit'}}
 */
export function barcodeProblem(digits) {
  if (typeof digits !== 'string' || digits === '') return { code: 'required' };
  if (/[^0-9]/.test(digits)) return { code: 'digits' };
  if (!VALID_LENGTHS.has(digits.length)) return { code: 'length', length: digits.length };
  if (!checkDigitOk(digits)) return { code: 'check_digit' };
  return null;
}

/**
 * Cache and upstream key: UPC-A (12 digits) gets a leading 0; 8 and 13 stay. Precondition: barcodeProblem(digits) === null.
 * @param {string} digits
 */
export function lookupKey(digits) {
  return digits.length === 12 ? `0${digits}` : digits;
}
