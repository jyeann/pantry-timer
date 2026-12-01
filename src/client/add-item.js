// The one client add path (design.md Interfaces, Rules 72, 124; ADR-0016). /app and /app/scan both call
// submitItem and map its outcome to their own texts and focus. No DOM here; the request goes through the
// injected api (src/client/api.js), never a direct network call.
import { validateInput } from '../items.js';

/**
 * @typedef {{id: number, name: string, expiry: string}} ServerItem
 * @typedef {{ kind: 'invalid', errors: {name?: string, date?: string} }
 *   | { kind: 'added', item: ServerItem, itemCount: number, version: number, sent: {name: string, expiry: string} }
 *   | { kind: 'fields', fields: Record<string, {code: string, message: string}> }
 *   | { kind: 'refused', code: string }
 *   | { kind: 'no_household' } | { kind: 'session' } | { kind: 'failed', name: string } | { kind: 'offline' }} AddOutcome
 *
 * `refused.code` is the server's 403 code: for POST /api/items that is limit_items, limit_fair_use or read_only
 * (Rules 67, 68), or csrf_failed, which /app has always shown with errorMessage(code) and still does.
 */

/**
 * Validate locally (frozen src/items.js), then POST /api/items {name, expiry}. The request starts before the
 * first await, so callers see no added delay.
 * @param {{api: {request: Function}, raw: {name: string, date: string}}} o
 * @returns {Promise<AddOutcome>}
 */
export async function submitItem({ api, raw }) {
  const v = validateInput(raw.name, raw.date);
  if (!v.ok) return { kind: 'invalid', errors: { ...v.errors } };
  const sent = { name: v.name, expiry: v.expiry };
  let r;
  try {
    r = await api.request('POST', '/api/items', { name: sent.name, expiry: sent.expiry });
  } catch {
    return { kind: 'offline' };
  }
  const code = r.body && r.body.error ? r.body.error.code : null;
  if (r.status === 201) {
    const { item, itemCount, version } = r.body;
    return { kind: 'added', item, itemCount, version, sent };
  }
  if (r.status === 401) return { kind: 'session' };
  if (r.status === 400 && r.body?.error?.fields) return { kind: 'fields', fields: r.body.error.fields };
  if (r.status === 403 && code === 'no_household') return { kind: 'no_household' };
  if (r.status === 403 && code) return { kind: 'refused', code };
  return { kind: 'failed', name: sent.name };
}
