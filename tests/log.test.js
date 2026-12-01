// Redacting JSON-line logger (design.md Rule 60).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger } from '../server/log.js';

const clock = { nowIso: () => '2026-06-15T16:00:00.000Z' };

function capture(production) {
  const lines = [];
  return { lines, log: createLogger({ write: (l) => lines.push(JSON.parse(l)), production, clock }) };
}

test('a request line holds only t, reqId, method, route, status, ms and userId when known', () => {
  const { lines, log } = capture(false);
  log.request({ reqId: 'r1', method: 'GET', route: '/api/items/:id', status: 200, ms: 1.5, userId: 7, body: 'secret', query: 'token=x' });
  log.request({ reqId: 'r2', method: 'GET', route: '/', status: 200, ms: 0.1 });
  assert.deepEqual(lines, [
    { t: '2026-06-15T16:00:00.000Z', reqId: 'r1', method: 'GET', route: '/api/items/:id', status: 200, ms: 1.5, userId: 7 },
    { t: '2026-06-15T16:00:00.000Z', reqId: 'r2', method: 'GET', route: '/', status: 200, ms: 0.1 },
  ]);
});

test('errors log name, code and stack frames but never the message (Rule 60)', () => {
  const { lines, log } = capture(false);
  const err = Object.assign(new Error('password=hunter2'), { code: 'ERR_X' });
  log.error(err, 'r1');
  assert.equal(lines[0].error.name, 'Error');
  assert.equal(lines[0].error.code, 'ERR_X');
  assert.match(lines[0].error.stack, /^\s+at /);
  assert.ok(!JSON.stringify(lines).includes('hunter2'));
});

test('production errors carry no stack, and non-Error throws are logged safely (Rule 60)', () => {
  const { lines, log } = capture(true);
  log.error(new TypeError('x'), 'r1');
  log.error('a string with a token', 'r2');
  assert.deepEqual(lines[0].error, { name: 'TypeError' });
  assert.deepEqual(lines[1].error, { name: 'Error' });
  assert.ok(!JSON.stringify(lines).includes('token'));
});

test('a null writer is silent', () => {
  const log = createLogger({ write: null, production: false, clock });
  assert.doesNotThrow(() => log.request({ reqId: 'r', method: 'GET', route: '/', status: 200, ms: 0 }));
});
