// Settings view helpers (ux.md J17.1, J18; design.md Rule 69).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWindow, renderSwitch, showText, tokenFrom } from '../src/client/settings-view.js';
import { reminderResultText } from '../src/client/outbox-view.js';

test('parseWindow accepts integers 1 to 7 only', () => {
  assert.equal(parseWindow('5'), 5);
  assert.equal(parseWindow(' 7 '), 7);
  for (const bad of ['0', '8', '9', '2.5', '', 'x', '-1', '100']) assert.equal(parseWindow(bad), null, bad);
});

test('renderSwitch sets aria-checked and the visible state word', () => {
  const attrs = {};
  const button = { setAttribute: (k, v) => { attrs[k] = v; } };
  const state = { textContent: '' };
  renderSwitch(button, state, false);
  assert.equal(attrs['aria-checked'], 'false');
  assert.equal(state.textContent, 'Off');
  renderSwitch(button, state, true);
  assert.equal(attrs['aria-checked'], 'true');
  assert.equal(state.textContent, 'On');
});

test('showText hides empty messages', () => {
  const el = { textContent: 'x', hidden: false };
  showText(el, '');
  assert.equal(el.hidden, true);
  showText(el, 'Saved.');
  assert.deepEqual(el, { textContent: 'Saved.', hidden: false });
});

test('tokenFrom reads only well-formed tokens', () => {
  assert.equal(tokenFrom(`?token=${'a'.repeat(43)}`), 'a'.repeat(43));
  assert.equal(tokenFrom('?token=<script>'), '');
  assert.equal(tokenFrom(''), '');
});

test('reminderResultText reports the count with the plural rule', () => {
  assert.equal(reminderResultText({ status: 200, body: { emailsWritten: 2 } }), 'Reminder job ran: 2 emails written.');
  assert.equal(reminderResultText({ status: 500, body: null }), 'Something went wrong on the server. Nothing was changed. Try again.');
});
