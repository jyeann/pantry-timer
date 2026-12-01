// The /dev/outbox "Advance clock to plan end" result line (ux.md J15.3; design.md Rule 63, Open question 10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceResultText } from '../src/client/outbox-view.js';

test('a 200 shows the new clock instant', () => {
  assert.equal(advanceResultText({ status: 200, body: { now: '2026-07-15T16:00:00.000Z' } }), 'Clock moved to 2026-07-15T16:00:00.000Z.');
});

test('409 no_subscription shows "No plan end to advance to."', () => {
  assert.equal(advanceResultText({ status: 409, body: { error: { code: 'no_subscription' } } }), 'No plan end to advance to.');
});

test('a 401 shows the session-ended text and anything else the generic server text', () => {
  assert.equal(advanceResultText({ status: 401, body: { error: { code: 'session_ended' } } }), 'Your session ended. Sign in again to continue.');
  assert.equal(advanceResultText({ status: 0, body: null }), 'Something went wrong on the server. Nothing was changed. Try again.');
  assert.equal(advanceResultText({ status: 200, body: {} }), 'Something went wrong on the server. Nothing was changed. Try again.');
});
