// Request body limits and JSON parsing (design.md Rules 55, 94; Security notes "Input limits").
import { HttpError } from './respond.js';

// lookup: change 2 Rule 105 / amended Rule 94 (POST /api/lookup carries only {"barcode": ...}).
export const BODY_LIMITS = Object.freeze({ default: 16 * 1024, import: 256 * 1024, webhook: 64 * 1024, lookup: 1024 });

/**
 * Read the raw body, refusing more than `limit` bytes with 413 before parsing (Rule 94).
 * @param {import('node:stream').Readable & {headers: Record<string, string | undefined>}} req
 * @param {number} limit
 * @returns {Promise<Buffer>}
 */
export function readBody(req, limit) {
  const tooLarge = () => new HttpError(413, 'body_too_large', { headers: { Connection: 'close' } });
  const declared = req.headers['content-length'];
  if (declared !== undefined && Number(declared) > limit) return Promise.reject(tooLarge());
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const onData = (chunk) => {
      size += chunk.length;
      if (size <= limit) { chunks.push(chunk); return; }
      // Stop keeping bytes; drain the rest (bounded by requestTimeout) so the 413 reaches the client.
      settled = true;
      req.off('data', onData);
      req.resume();
      reject(tooLarge());
    };
    req.on('data', onData);
    req.on('end', () => { if (!settled) { settled = true; resolve(Buffer.concat(chunks)); } });
    req.on('error', (err) => { if (!settled) { settled = true; reject(err); } });
  });
}

/** True when the Content-Type is application/json (parameters allowed). */
export function isJsonType(contentType) {
  return typeof contentType === 'string' && /^application\/json\s*(;|$)/i.test(contentType);
}

/**
 * Parse a write body: empty means {}; a non-empty body needs application/json (415) and must be a JSON object (400).
 * @param {Buffer} buf
 * @param {string | undefined} contentType
 * @returns {Record<string, unknown>}
 */
export function parseJsonObject(buf, contentType) {
  if (buf.length === 0) return {};
  if (!isJsonType(contentType)) throw new HttpError(415, 'unsupported_media_type');
  let value;
  try {
    value = JSON.parse(buf.toString('utf8'));
  } catch {
    throw new HttpError(400, 'bad_json');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'bad_json');
  return value;
}
