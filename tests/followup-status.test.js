// Round 2 (a11y LOW): writing the same text to the status region twice must be announced twice.
// A live region only announces a CHANGE, so identical consecutive writes need an intermediate mutation.
// Observable (fake DOM, tests/fake-dom.js): every textContent assignment on the region is recorded; between the first and
// the last assignment of the text there is at least one assignment of a different value (e.g. '' then the text), and after
// the writes settle the visible text is the text (zero-width and no-break spaces ignored).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument } from './fake-dom.js';
import { writeStatus } from '../src/client/frame.js';

function recordedRegion() {
  const doc = createDocument();
  const region = doc.createElement('div');
  region.setAttribute('role', 'status');
  doc.body.append(region);
  const proto = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(region), 'textContent');
  const assigned = [];
  Object.defineProperty(region, 'textContent', {
    get() { return proto.get.call(region); },
    set(v) { assigned.push(String(v)); proto.set.call(region, v); },
  });
  return { region, assigned };
}

const visible = (s) => s.replace(/[​ ]/g, '').trim();

test('writing the identical status text twice mutates the region in between so it is announced again', async () => {
  const { region, assigned } = recordedRegion();
  writeStatus(region, 'Saved.');
  writeStatus(region, 'Saved.');
  await new Promise((r) => setTimeout(r, 300)); // an implementation may restore the text on a timer or microtask
  const first = assigned.indexOf('Saved.');
  const last = assigned.lastIndexOf('Saved.');
  assert.ok(first >= 0, `the text was written: ${JSON.stringify(assigned)}`);
  assert.ok(last > first && assigned.slice(first + 1, last).some((v) => v !== 'Saved.'),
    `a different value was assigned between the two identical writes: ${JSON.stringify(assigned)}`);
  assert.equal(visible(region.textContent), 'Saved.', 'the settled text is the message');
});

test('a different second text is written as is', () => {
  const { region } = recordedRegion();
  writeStatus(region, 'One.');
  writeStatus(region, 'Two.');
  assert.equal(visible(region.textContent), 'Two.');
});
