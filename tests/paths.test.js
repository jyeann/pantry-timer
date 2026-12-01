// safeNextPath and /app/scan (design.md Rules 61, 78, 127, Conflict C9; ticket T2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath } from '../src/shared/paths.js';
import { sessionEndedPath } from '../src/client/drafts.js';

test('safeNextPath accepts /app/scan (Rule 127, C9)', () => {
  assert.equal(safeNextPath('/app/scan'), '/app/scan');
});

test('safeNextPath still refuses look-alikes of /app/scan', () => {
  for (const bad of ['/app/scan/', '/app/scan?x=1', '/app/scanner', '/app/scan/../x', '/app/sc', '/app//scan', '//app/scan', '/app/scan#x']) {
    assert.equal(safeNextPath(bad), '/app', bad);
  }
});

test('the session-ended path for /app/scan survives the sign-in round trip (Rule 78)', () => {
  const p = sessionEndedPath('/app/scan');
  assert.equal(p, '/signin?next=%2Fapp%2Fscan&notice=session-ended');
  const next = new URLSearchParams(p.split('?')[1]).get('next');
  assert.equal(safeNextPath(next), '/app/scan');
});
