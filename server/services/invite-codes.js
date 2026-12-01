// Link code generation (design.md Rule 65): crypto.randomInt per character, retried on a UNIQUE collision.
import { randomInt as cryptoRandomInt } from 'node:crypto';
import { CODE_LETTERS } from '../../src/shared/invites.js';

const MAX_TRIES = 8;

/**
 * @param {(max: number) => number} [randomInt] uniform integer in [0, max)
 * @returns {string} e.g. ABCD-1234
 */
export function newLinkCode(randomInt = cryptoRandomInt) {
  let letters = '';
  for (let i = 0; i < 4; i += 1) letters += CODE_LETTERS[randomInt(CODE_LETTERS.length)];
  let digits = '';
  for (let i = 0; i < 4; i += 1) digits += String(randomInt(10));
  return `${letters}-${digits}`;
}

const isCodeCollision = (err) => err && typeof err.message === 'string' && err.message.includes('UNIQUE constraint failed: invites.code');

/**
 * Insert with a fresh code until no collision, at most MAX_TRIES times.
 * @param {() => string} makeCode
 * @param {(code: string) => void} insert throws on a UNIQUE collision
 * @returns {string} the code that was inserted
 */
export function insertWithRetry(makeCode, insert) {
  for (let i = 1; ; i += 1) {
    const code = makeCode();
    try {
      insert(code);
      return code;
    } catch (err) {
      if (!isCodeCollision(err) || i >= MAX_TRIES) throw err;
    }
  }
}
