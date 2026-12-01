// POST /api/lookup -> LookupOutcome (design.md Interfaces, Rule 106 client mapping, Conflict C10; ux.md J29 to J32).
// The request goes through the injected api helper (src/client/api.js: same origin, CSRF header); the body holds
// the digits only (ux.md J38). An HTTP 404 or any unexpected status is "failed", never "unknown" (C10).

const PROBLEMS = new Set(['required', 'digits', 'length', 'check_digit']);

/**
 * @typedef {{ kind: 'found', name: string } | { kind: 'unknown' } | { kind: 'failed' } | { kind: 'rate_limited' }
 *   | { kind: 'read_only' } | { kind: 'no_household' } | { kind: 'session' } | { kind: 'offline' }
 *   | { kind: 'invalid', problem: {code: 'required'} | {code: 'digits'} | {code: 'length', length: number} | {code: 'check_digit'} }} LookupOutcome
 */

/**
 * @param {{api: {request: Function}, digits: string}} o digits: the stripped, checked digits as typed (the server
 *   normalises 12 digits to 13 for the lookup only, design.md API)
 * @returns {Promise<LookupOutcome>}
 */
export async function lookupBarcode({ api, digits }) {
  let r;
  try {
    r = await api.request('POST', '/api/lookup', { barcode: digits });
  } catch {
    return { kind: 'offline' };
  }
  if (!r || typeof r.status !== 'number') return { kind: 'failed' };
  const body = r.body;
  const code = body && body.error && typeof body.error.code === 'string' ? body.error.code : null;
  if (r.status === 200) {
    if (body && body.result === 'found' && typeof body.name === 'string' && body.name.trim() !== '') return { kind: 'found', name: body.name };
    if (body && (body.result === 'unknown' || body.result === 'found')) return { kind: 'unknown' };
    return { kind: 'failed' };
  }
  if (r.status === 429) return { kind: 'rate_limited' };
  if (r.status === 401) return { kind: 'session' };
  if (r.status === 403 && code === 'read_only') return { kind: 'read_only' };
  if (r.status === 403 && code === 'no_household') return { kind: 'no_household' };
  if (r.status === 400) {
    const f = body && body.error && body.error.fields ? body.error.fields.barcode : null;
    if (f && PROBLEMS.has(f.code)) {
      if (f.code !== 'length') return { kind: 'invalid', problem: { code: f.code } };
      const n = f.params && Number.isInteger(f.params.length) ? f.params.length : digits.length;
      return { kind: 'invalid', problem: { code: 'length', length: n } };
    }
  }
  return { kind: 'failed' };
}
