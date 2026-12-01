// Product name cleaning (design.md Rule 109, ADR-0010). Pure. Upstream names are untrusted community text; the result
// is plain text that always passes the frozen validateInput name rule, or '' (which the caller reads as unknown).
import { normaliseName } from '../../src/items.js';

/** \p{Cc} plus the bidirectional and invisible controls Rule 109 lists. */
const CONTROLS = /[\p{Cc}؜​‎‏‪-‮⁠⁦-⁩﻿]/gu;
const SPACE_RUNS = /\s+/gu;

/**
 * @param {unknown} raw product.product_name as received
 * @returns {string} cleaned name, '' for unknown
 */
export function cleanProductName(raw) {
  if (typeof raw !== 'string') return '';
  // review-round-1.md S3: well-formed first (lone surrogates -> U+FFFD), so the first answer and the cached one match.
  const s = raw.toWellFormed().normalize('NFC').replace(CONTROLS, '').replace(SPACE_RUNS, ' ');
  return normaliseName(s);
}
