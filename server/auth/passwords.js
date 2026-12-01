// Password hashing (design.md Auth and sessions, Rules 49 to 51): scrypt, parameters stored with the hash.
import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';

export const SCRYPT = Object.freeze({ N: 32768, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 });
const MIN_PRODUCTION_N = 32768;
const HASH_RE = /^scrypt\$(\d{1,7})\$(\d{1,2})\$(\d{1,2})\$([A-Za-z0-9_-]{16,64})\$([A-Za-z0-9_-]{16,128})$/;

/** Constant hash of a throwaway password; an unknown email is checked against it so timing matches (Rule 51). */
export const DUMMY_HASH = 'scrypt$32768$8$1$RRXEHcUo7eRUb7V_N9kFhQ$OQb9iA7_lzHWHuEvxC69gMnDYnPRg1uTGX2GMuHgLo97tGE1e_SiTwKTAmLJKbRYMMci8ARJ_Wz_74IrN-_orQ';

function derive(password, salt, { N, r, p, keylen }) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, { N, r, p, maxmem: SCRYPT.maxmem }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/**
 * @param {unknown} stored
 * @returns {{N: number, r: number, p: number, salt: Buffer, key: Buffer} | null}
 */
export function parseHash(stored) {
  if (typeof stored !== 'string') return null;
  const m = HASH_RE.exec(stored);
  if (!m) return null;
  const [N, r, p] = [Number(m[1]), Number(m[2]), Number(m[3])];
  // N must be a power of two above 1 (scrypt requirement).
  if (N < 2 || (N & (N - 1)) !== 0 || r < 1 || p < 1) return null;
  return { N, r, p, salt: Buffer.from(m[4], 'base64url'), key: Buffer.from(m[5], 'base64url') };
}

/**
 * @param {string} password never trimmed or normalised (Rule 49)
 * @param {{N?: number}} [options] N is for fast unit tests only; the product always uses the default
 * @returns {Promise<string>} `scrypt$N$r$p$<salt b64url>$<key b64url>`
 */
export async function hashPassword(password, { N = SCRYPT.N } = {}) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, { ...SCRYPT, N });
  return `scrypt$${N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

/**
 * Constant-time compare on equal-length buffers (Rule 51). Production refuses N below 32768 (Rule 50).
 * @param {string} password
 * @param {unknown} stored
 * @param {{production?: boolean}} [options]
 */
export async function verifyPassword(password, stored, { production = false } = {}) {
  const h = parseHash(stored);
  if (!h || typeof password !== 'string') return false;
  if (production && h.N < MIN_PRODUCTION_N) return false;
  const key = await derive(password, h.salt, { N: h.N, r: h.r, p: h.p, keylen: h.key.length });
  return key.length === h.key.length && timingSafeEqual(key, h.key);
}
