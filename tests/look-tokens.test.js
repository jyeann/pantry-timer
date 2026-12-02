// Look A is data: token files, a generated tokens.css and a stylesheet that may only use them.
// Sources: docs/product/pantry-timer-saas-2/design.md (Architecture, Testability), adr/0001 to 0003,
// ux.md "Accessibility and responsive rules" (contrast), design-approved-page.md (the approved values).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(read(p));
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

test('the director token file is in the repo, unchanged from the approved snapshot (claude-setup 15f3077)', () => {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'design/tokens.json'))).digest('hex');
  assert.equal(sha, 'b196e4b6de88bed9d6429cd7c32bba21e194dc23a8bf0eeffa18264a2d58ca60');
});

test('public/tokens.css is generated from the token files and is up to date (ADR 0001)', async () => {
  const { buildTokensCss } = await import('../scripts/build-tokens.js');
  const css = buildTokensCss(json('design/tokens.json'), json('design/tokens.proposed.json'));
  assert.equal(read('public/tokens.css'), css);
});

test('tokens.css carries the approved Look A values and declares a light-only scheme (ADR 0003)', () => {
  const t = read('public/tokens.css');
  for (const [name, value] of [['color-surface', '#FBFAF8'], ['color-text', '#030303'], ['color-card', '#FFFFFF'], ['color-accent', '#4B73FF'], ['color-text-muted', '#636363'], ['radius-card', '28px'], ['radius-control', '16px']]) {
    assert.match(t, new RegExp(`--${name}:\\s*${value.replace('#', '#')}`, 'i'), name);
  }
  assert.match(t, /color-scheme:\s*light\b(?!\s+dark)/);
  assert.doesNotMatch(t, /prefers-color-scheme/);
});

test('app.css uses tokens only: no raw colour, pixel size, shadow or dark scheme (design.md Architecture)', () => {
  const css = strip(read('public/app.css'));
  const decls = [...css.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).join(';');
  assert.doesNotMatch(decls, /#[0-9a-f]{3,8}\b/i, 'raw hex in a declaration');
  assert.doesNotMatch(css, /\b(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(/i, 'raw colour function');
  assert.doesNotMatch(css.replace(/@media[^{]*/g, ''), /\d\s*px\b/, 'pixel size outside a breakpoint');
  for (const [, v] of css.matchAll(/box-shadow\s*:\s*([^;}]+)/g)) assert.match(v.trim(), /^(none|var\(--shadow-[a-z-]+\))$/, `shadow ${v}`);
  for (const [, v] of css.matchAll(/font-size\s*:\s*([^;}]+)/g)) assert.match(v.trim(), /^(inherit|var\(--text-[a-z0-9-]+-size\))$/, `font-size ${v}`);
  assert.doesNotMatch(css, /prefers-color-scheme/);
  assert.doesNotMatch(css, /@import/);
  assert.doesNotMatch(css, /color-scheme\s*:[^;}]*dark/);
  for (const [, u] of css.matchAll(/url\(\s*['"]?([^'")]+)/g)) assert.match(u, /^\/fonts\//, 'fonts only from the own origin');
});

test('every page links tokens.css before app.css and keeps styles out of the markup (CSP style-src self)', () => {
  const pages = fs.readdirSync(path.join(root, 'public')).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length >= 20, 'the 20 pages');
  for (const f of pages) {
    const html = read(`public/${f}`);
    const tok = html.indexOf('href="/tokens.css"');
    const app = html.indexOf('href="/app.css"');
    assert.ok(tok > -1 && app > tok, `${f}: tokens.css then app.css`);
    assert.doesNotMatch(html, /<style\b|\sstyle\s*=/i, `${f}: no inline style`);
  }
});

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('the token colour pairs the pages use meet WCAG 2.2 AA (ux.md rules; accent is never body text)', () => {
  const d = json('design/tokens.json').color;
  const p = json('design/tokens.proposed.json').color;
  const c = { surface: d.surface.$value, text: d.text.$value, card: d.card.$value, accent: d.accent.$value, muted: p['text-muted'].$value };
  for (const [fg, bg, min] of [['text', 'surface', 4.5], ['text', 'card', 4.5], ['muted', 'surface', 4.5], ['muted', 'card', 4.5], ['card', 'text', 4.5], ['text', 'accent', 4.5], ['accent', 'surface', 3], ['accent', 'card', 3]]) {
    assert.ok(ratio(c[fg], c[bg]) >= min, `${fg} on ${bg} is ${ratio(c[fg], c[bg]).toFixed(2)}, needs ${min}`);
  }
});
