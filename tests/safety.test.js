// Static safety scan (design.md Rules 20, 22, 28 and Security notes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const srcFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const BANNED = [
  ['innerHTML', /\binnerHTML\b/],
  ['outerHTML', /\bouterHTML\b/],
  ['insertAdjacentHTML', /\binsertAdjacentHTML\b/],
  ['document.write', /\bdocument\s*\.\s*write(ln)?\b/],
  ['eval', /\beval\s*\(/],
  ['new Function', /\bnew\s+Function\b/],
  ['string setTimeout', /\bset(Timeout|Interval)\s*\(\s*['"`]/],
  ['fetch', /\bfetch\s*\(/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/],
  ['WebSocket', /\bWebSocket\b/],
  ['EventSource', /\bEventSource\b/],
  ['sendBeacon', /\bsendBeacon\b/],
];

test('src contains the expected modules', () => {
  for (const f of ['dates.js', 'status.js', 'items.js', 'storage.js', 'view.js', 'main.js']) {
    assert.ok(srcFiles.includes(f), f);
  }
});

for (const file of srcFiles) {
  test(`src/${file} uses no banned HTML, code-evaluation or network API`, () => {
    const code = fs.readFileSync(path.join(srcDir, file), 'utf8');
    for (const [label, re] of BANNED) assert.doesNotMatch(code, re, `${file} uses ${label}`);
  });
}

test('pure modules do not touch window, document or localStorage', () => {
  for (const f of ['dates.js', 'status.js', 'items.js', 'storage.js']) {
    const code = fs.readFileSync(path.join(srcDir, f), 'utf8');
    assert.doesNotMatch(code, /\b(window|document|localStorage)\b/, f);
  }
});

test('index.html has no inline script bodies', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 1, 'loads a module script');
  for (const [, attrs, body] of scripts) {
    assert.match(attrs, /\bsrc=/, 'every script has src');
    assert.equal(body.trim(), '', 'script body is empty');
  }
});

test('index.html has no style elements, style attributes or on* handler attributes', () => {
  assert.doesNotMatch(html, /<style\b/i);
  assert.doesNotMatch(html, /\sstyle\s*=/i);
  assert.doesNotMatch(html, /<[^>]*\son[a-z]+\s*=/i);
});

test('index.html puts the CSP meta first in head with connect-src none', () => {
  const head = /<head>\s*([\s\S]*?)<\/head>/i.exec(html)[1];
  const first = /^<meta[^>]*>/i.exec(head.trim())[0];
  assert.match(first, /http-equiv="Content-Security-Policy"/);
  assert.match(first, /default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'/);
});

test('index.html declares lang, title, favicon, referrer and links only local files', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Pantry Timer<\/title>/);
  assert.match(html, /<link rel="icon" href="data:,">/);
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
  assert.match(html, /<link rel="stylesheet" href="app.css">/);
  assert.match(html, /<script type="module" src="src\/main.js"><\/script>/);
  assert.doesNotMatch(html, /https?:\/\//);
});

test('index.html has the form, fields, error slots and empty status region from design.md', () => {
  assert.match(html, /<form[^>]*\bnovalidate\b/);
  assert.match(html, /<input id="name" maxlength="100" placeholder="e.g. Milk" autocomplete="off"[^>]*>/);
  assert.match(html, /<input id="date" type="date"[^>]*>/);
  assert.doesNotMatch(html, /\brequired\b/);
  assert.match(html, /id="name-error"[^>]*hidden[^>]*>Enter a name for the item\.</);
  assert.match(html, /id="date-error"[^>]*hidden[^>]*>Choose an expiry date\.</);
  assert.match(html, /<div role="status" id="status" class="sr"><\/div>/);
});

test('index.html has the hidden unreadable-data note above the empty message, outside any live region (Rule 15)', () => {
  const note = '<p id="unreadable" class="note" hidden>Your saved list could not be read, so it starts empty.</p>';
  const at = html.indexOf(note);
  assert.ok(at >= 0, 'p#unreadable with the exact copy, hidden in the initial HTML');
  const emptyAt = html.indexOf('id="empty"');
  assert.ok(emptyAt > at, 'p#unreadable comes before the empty message');
  assert.doesNotMatch(note, /aria-live|role=/);
});
