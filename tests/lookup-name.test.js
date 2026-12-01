// design.md Rule 109 (ADR-0010): product name cleaning. The output passes the frozen validateInput name rule or is ''.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanProductName } from '../server/lookup/name.js';
import { validateInput } from '../src/items.js';
import { DIRTY_NAME } from './fixtures/off-fixture.js';

test('1. a non-string becomes the empty string', () => {
  for (const v of [undefined, null, 42, true, {}, [], ['Milk'], { toString: () => 'Milk' }, Symbol('x'), 10n]) {
    assert.equal(cleanProductName(v), '', String(typeof v));
  }
});

test('2. NFC: a decomposed accent becomes one code point', () => {
  assert.equal(cleanProductName('Café au lait'), 'Café au lait');
  assert.equal(Array.from(cleanProductName('é')).length, 1);
});

test('3. removes \\p{Cc} and every listed bidi and invisible control', () => {
  const listed = ['؜', '​', '‎', '‏', '‪', '‫', '‬', '‭', '‮', '⁠',
    '⁦', '⁧', '⁨', '⁩', '﻿'];
  for (const c of listed) assert.equal(cleanProductName(`Ab${c}cd`), 'Abcd', `U+${c.codePointAt(0).toString(16)}`);
  for (const c of ['\u0000', '\u0007', '\u001B', '\u007F', '\u0085', '\u009F']) assert.equal(cleanProductName(`Ab${c}cd`), 'Abcd');
  // Not listed: zero-width joiner stays (emoji sequences need it).
  assert.equal(cleanProductName('a‍b'), 'a‍b');
});

test('3 before 4: tab, newline and CR are \\p{Cc}, so they are removed before whitespace is collapsed', () => {
  assert.equal(cleanProductName('Peanut\tnoodles'), 'Peanutnoodles');
  assert.equal(cleanProductName('Peanut \t\n noodles'), 'Peanut noodles');
});

test('4. each run of other whitespace becomes one space', () => {
  assert.equal(cleanProductName('Coca  Cola   Zero'), 'Coca Cola Zero');
  assert.equal(cleanProductName('a 　b'), 'a b');
});

test('5. normaliseName: trim, 100 code points, trim again', () => {
  assert.equal(cleanProductName('   Milk   '), 'Milk');
  assert.equal(cleanProductName('x'.repeat(150)), 'x'.repeat(100));
  assert.equal(cleanProductName(`${'x'.repeat(99)} yz`), 'x'.repeat(99));
});

test('empty, whitespace-only and control-only names clean to the empty string (unknown)', () => {
  for (const v of ['', '   ', '\t\n', '​‮', '   ']) assert.equal(cleanProductName(v), '', JSON.stringify(v));
});

test('the 5000000000081 fixture name is cleaned to 100 code points', () => {
  const out = cleanProductName(DIRTY_NAME);
  assert.equal(out, `Mixed up name ${'x'.repeat(86)}`);
  assert.equal(Array.from(out).length, 100);
});

test('an emoji is not split at the 100 code point cut', () => {
  const out = cleanProductName(`${'a'.repeat(99)}\u{1F600}tail`);
  assert.equal(out, `${'a'.repeat(99)}\u{1F600}`);
  assert.equal(Array.from(out).length, 100);
  assert.ok(out.isWellFormed());
});

test('HTML entities and markup are kept as text', () => {
  assert.equal(cleanProductName('Ben &amp; Jerry <b>'), 'Ben &amp; Jerry <b>');
});

test('every non-empty output passes the frozen validateInput name rule unchanged', () => {
  for (const v of [DIRTY_NAME, 'Coca-Cola Original', `${'é'.repeat(120)}`, ' ‮evil‬ ', 'a b']) {
    const name = cleanProductName(v);
    const r = validateInput(name, '2026-12-31');
    assert.equal(r.ok, true);
    assert.equal(r.name, name);
  }
});

test('review-round-1.md S3: lone surrogates become U+FFFD before cleaning, so the first answer equals the cached one', () => {
  assert.equal(cleanProductName('Soup \uD800 pot'), 'Soup � pot');
  assert.equal(cleanProductName('\uDC00Tea'), '�Tea');
  const once = cleanProductName(`Mix\uD83D ${'y'.repeat(120)}`);
  assert.ok(once.isWellFormed());
  // What SQLite / JSON round-trips hand back is the well-formed text; cleaning it again changes nothing.
  assert.equal(cleanProductName(once), once);
});
