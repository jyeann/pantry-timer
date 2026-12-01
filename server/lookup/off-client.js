// Upstream client for Open Food Facts (design.md Rules 107, 108, Security notes "SSRF" and "Response limits",
// ADR-0010). The only server file allowed to call fetch( (tests/safety.test.js). get() never throws: every problem is a
// `failed` outcome with a reason code; upstream text never leaves this module.
import { cleanProductName } from './name.js';
import { LOOKUP, OFF_BASE_URL } from '../services/lookup.js';
import { isJsonType } from '../http/body.js';

/**
 * @typedef {{outcome: 'found', name: string} | {outcome: 'unknown'}
 *   | {outcome: 'failed', reason: 'timeout'|'network'|'status'|'redirect'|'type'|'size'|'json'|'mismatch',
 *      status?: number, retryAfterSeconds?: number}} Upstream
 */

/** Rule 115: the test fixture is the only other base the client accepts. */
const LOOPBACK_BASE = /^http:\/\/127\.0\.0\.1:[0-9]{1,5}$/;
/** Rule 104 keys: EAN-8 or 13 digits (UPC-A already padded). Re-checked right before the URL is built. */
const KEY_RE = /^\d{8}(\d{5})?$/;
const QUERY = '.json?fields=code,product_name';

const failed = (reason, extra = {}) => ({ outcome: 'failed', reason, ...extra });
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isAbort = (err) => err !== null && typeof err === 'object' && (err.name === 'TimeoutError' || err.name === 'AbortError');

/** Read the body as a stream, counting decoded bytes; null when it goes over `max` (the stream is cancelled). */
async function readCapped(body, max) {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

/** Drop a body we do not read (Rule 108.2 drains a 404 up to the cap; redirects and errors are cancelled). */
async function discard(res, max) {
  try {
    if (max > 0) await readCapped(res.body, max);
    else await res.body?.cancel();
  } catch { /* ignored: the outcome is already decided */ }
}

/** Retry-After as delta-seconds only; an HTTP date or anything else is ignored (the budget then uses its default). */
function retryAfterOf(res) {
  const raw = res.headers.get('retry-after');
  if (raw === null) return undefined;
  const t = raw.trim();
  return /^\d{1,9}$/.test(t) ? Number(t) : undefined;
}

/**
 * @param {Response} res
 * @param {string} key
 * @param {number} maxBytes
 * @returns {Promise<Upstream>}
 */
async function interpret(res, key, maxBytes) {
  const { status } = res;
  if (status >= 300 && status <= 399) { await discard(res, 0); return failed('redirect', { status }); }
  if (status === 404) { await discard(res, maxBytes); return { outcome: 'unknown' }; }
  if (status === 429 || status === 503) {
    await discard(res, 0);
    const retryAfterSeconds = retryAfterOf(res);
    return failed('status', retryAfterSeconds === undefined ? { status } : { status, retryAfterSeconds });
  }
  if (status !== 200) { await discard(res, 0); return failed('status', { status }); }

  // review-round-1.md S2: the same strict JSON-type test as the request side (application/json, parameters only).
  if (!isJsonType(res.headers.get('content-type'))) { await discard(res, 0); return failed('type'); }

  const bytes = await readCapped(res.body, maxBytes);
  if (bytes === null) return failed('size');
  let data;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return failed('json');
  }
  if (!isObject(data)) return failed('json');

  // Only status, code and product.product_name are read, each own property with a type check (no spreading).
  // review-round-1.md S1: `code` must be an own string equal to the key after padding to 13; anything else (a number,
  // missing, another type) is a mismatch.
  const code = Object.hasOwn(data, 'code') ? data.code : undefined;
  if (typeof code !== 'string' || code.padStart(13, '0') !== key.padStart(13, '0')) return failed('mismatch');
  const product = Object.hasOwn(data, 'product') ? data.product : undefined;
  if ((Object.hasOwn(data, 'status') ? data.status : undefined) !== 1 || !isObject(product)) return { outcome: 'unknown' };
  const name = cleanProductName(Object.hasOwn(product, 'product_name') ? product.product_name : undefined);
  return name === '' ? { outcome: 'unknown' } : { outcome: 'found', name };
}

/**
 * @param {{baseUrl?: string, userAgent?: string, timeoutMs?: number, maxBytes?: number, fetchImpl?: typeof fetch}} [o]
 *   baseUrl: the constant host, or http://127.0.0.1:<port> (test fixture, Rule 115); anything else throws here.
 * @returns {{get(key: string): Promise<Upstream>}}
 */
export function createOffClient({
  baseUrl = OFF_BASE_URL, userAgent = LOOKUP.USER_AGENT, timeoutMs = LOOKUP.TIMEOUT_MS, maxBytes = LOOKUP.MAX_BYTES,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (baseUrl !== OFF_BASE_URL && !(typeof baseUrl === 'string' && LOOPBACK_BASE.test(baseUrl))) {
    throw new TypeError('lookup base URL must be the Open Food Facts host or http://127.0.0.1:<port>');
  }
  const base = new URL(baseUrl);
  const headers = Object.freeze({ 'User-Agent': userAgent, Accept: 'application/json' });

  return {
    /** @param {string} key 8 or 13 digits @returns {Promise<Upstream>} */
    async get(key) {
      if (typeof key !== 'string' || !KEY_RE.test(key)) return failed('network'); // never sent (precondition broken)
      const url = new URL(`/api/v2/product/${key}${QUERY}`, base);
      if (url.protocol !== base.protocol || url.host !== base.host) return failed('network');
      try {
        const res = await fetchImpl(url.href, {
          method: 'GET',
          headers: { ...headers },
          redirect: 'manual',
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!(res instanceof Response)) return failed('network');
        return await interpret(res, key, maxBytes);
      } catch (err) {
        return isAbort(err) ? failed('timeout') : failed('network');
      }
    },
  };
}
