// src/shared/copy.js is the one copy source (design.md Rule 38); the static shells must carry its strings verbatim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { errorMessage, SERVER_ERROR, FRAME, LANDING, LEGAL_DRAFT_BANNER, SIGNIN_REQUIRED_NOTICE } from '../src/shared/copy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = (name) => fs.readFileSync(path.join(root, 'public', `${name}.html`), 'utf8');
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

test('generic HTTP errors show the generic server text (API "Generic errors")', () => {
  assert.equal(SERVER_ERROR, 'Something went wrong on the server. Nothing was changed. Try again.');
  for (const code of ['server_error', 'csrf_failed', 'body_too_large', 'unsupported_media_type', 'uri_too_long', 'bad_json']) {
    assert.equal(errorMessage(code), SERVER_ERROR, code);
  }
});

test('not_found uses the J12 text and unknown codes fall back to the generic server text', () => {
  assert.equal(errorMessage('not_found'), 'Not found. This item does not exist or is not in your household.');
  assert.equal(errorMessage('no_such_code'), SERVER_ERROR);
  assert.equal(errorMessage('__proto__'), SERVER_ERROR);
});

test('the landing page carries every landing string from copy.js (ux.md J1, Copy)', () => {
  const html = page('index');
  const strings = [LANDING.h1, LANDING.tagline, LANDING.signUpFree, LANDING.signIn, LANDING.signUp, LANDING.startFree, LANDING.startFreeUpgrade,
    ...LANDING.features, ...LANDING.freeCard, ...LANDING.householdCard];
  for (const s of strings) assert.ok(html.includes(`>${escape(s)}<`), s);
});

test('every page carries the frame strings (ux.md "Every page has the same frame")', () => {
  for (const f of fs.readdirSync(path.join(root, 'public')).filter((n) => n.endsWith('.html'))) {
    const html = page(f.slice(0, -5));
    for (const s of Object.values(FRAME)) assert.ok(html.includes(`>${s}<`), `${f}: ${s}`);
  }
});

test('terms and privacy start main with the draft banner (ux.md J22)', () => {
  for (const name of ['terms', 'privacy']) {
    assert.match(page(name), new RegExp(`<main[^>]*>\\s*<p class="banner">${LEGAL_DRAFT_BANNER.replace('.', '\\.')}</p>`), name);
  }
});

test('the sign-in shell holds the signed-out notice (ux.md J4.2)', () => {
  assert.ok(page('signin').includes(`>${SIGNIN_REQUIRED_NOTICE}<`));
});
