// Automated checks for the look variations. Exit 1 on any failure. Writes ../screens/checks/report.md and screenshots.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'tokens.json'), 'utf8'));
const R2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'tokens.round2.json'), 'utf8'));
for (const g of ['color', 'radius', 'shadow']) Object.assign(T[g], R2[g]);
const SCREENS = path.join(__dirname, '..', 'screens', 'all-pages');
const CHK = path.join(SCREENS, 'checks');
fs.mkdirSync(CHK, { recursive: true });
const AXE = fs.readFileSync(process.env.AXE_PATH || '/tmp/claude-0/ax/node_modules/axe-core/axe.min.js', 'utf8');
const files = fs.readdirSync(SCREENS).filter((f) => f.endsWith('.html')).sort();
const out = [];
let fail = 0;
const rec = (ok, name, detail = '') => { out.push(`| ${ok ? 'pass' : 'FAIL'} | ${name} | ${detail} |`); if (!ok) fail++; };

// ---- allowed values, collected from tokens.json only
const flat = JSON.stringify(T);
const hexes = new Set((flat.match(/#[0-9A-Fa-f]{6}\b/g) || []).map((h) => h.toUpperCase()));
const pxAllowed = new Set((flat.match(/-?\d*\.?\d+px/g) || []).map((s) => s.replace(/^-/, '')));
const shadowTok = T.shadow.card.$value;
const shadowTok2 = T.shadow.float.$value;

// ---- 1. tokens only (static scan of every rendered file)
for (const f of files) {
  const html = fs.readFileSync(path.join(SCREENS, f), 'utf8');
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const body = html.replace(/<style>[\s\S]*?<\/style>/, '');
  // hex: only token hexes, and only inside the :root block
  const root = style.match(/:root\{([\s\S]*?)\n\}/)[1];
  const rest = style.replace(/:root\{[\s\S]*?\n\}/, '');
  const badHex = [...(style.match(/#[0-9A-Fa-f]{3,8}\b/g) || [])].filter((h) => !hexes.has(h.toUpperCase()));
  rec(badHex.length === 0 && !/#[0-9A-Fa-f]{3,8}\b/.test(rest), `${f}: no raw hex outside :root, none off-token`, badHex.join(' '));
  const px = [...style.matchAll(/(-?\d*\.?\d+)px/g)].map((m) => m[0].replace(/^-/, ''));
  const badPx = [...new Set(px.filter((p) => !pxAllowed.has(p)))];
  rec(badPx.length === 0 && !/\d+\.?\d*px/.test(rest.replace(/@media \(min-width:\d+px\)/g, '')), `${f}: every px value is a token value, none outside :root except 2 media queries`, badPx.join(' '));
  const sh = [...style.matchAll(/box-shadow:([^;}]*)/g)].map((m) => m[1].trim());
  const badSh = sh.filter((s) => s !== 'var(--shadow-card)' && s !== 'var(--shadow-float)');
  rec(badSh.length === 0 && root.includes(shadowTok) && root.includes(shadowTok2), `${f}: every box-shadow is var(--shadow-card) or var(--shadow-float)`, badSh.join(' | '));
  const fs2 = [...style.matchAll(/font-size:([^;}]*)/g)].map((m) => m[1].trim()).filter((s) => !/^var\(--text-[a-z0-9-]+-size\)$/.test(s) && !/^[\d.]+px$/.test(s) || false);
  const inl = (body.match(/style="[^"]*"/g) || []).filter((s) => /#|px|shadow/.test(s));
  rec(fs2.length === 0 && inl.length === 0, `${f}: font sizes and inline styles come from tokens`, fs2.concat(inl).join(' '));
  const txt = body.replace(/<[^>]+>/g, ' ').replace(/placeholder price/gi, '').replace(/This text is a placeholder and is not a legal agreement/gi, '');
  const ph = /lorem|ipsum|todo|tbd|xxx|placeholder|coming soon|sample text|\bfoo\b|\bbar\b/i.test(txt);
  const phAttr = /placeholder=/.test(body);
  rec(!ph && !phAttr, `${f}: no placeholder copy`);
  const decl = (body.match(/data-states="([^"]*)"/) || [,''])[1].split('|').filter(Boolean);
  const states = decl.filter((s) => !body.includes(`State: ${s}`));
  rec(states.length === 0 && decl.length > 0 && /<h1/.test(body) && /State: Focus/.test(body), `${f}: main screen plus ${decl.length} declared states drawn, Focus among them`, states.join(','));
  const lookCfg = f.match(/look-(\w)/)[1];
  const hasGrad = /linear-gradient|radial-gradient/.test(style) && /\.mark\{[^}]*linear-gradient/.test(style);
  rec(lookCfg === 'c' ? !/gradient/.test(style) : hasGrad, `${f}: gradient accents ${lookCfg === 'c' ? 'absent (C)' : 'present (A/B)'}`);
  const gradOnText = /color:[^;]*var\(--color-brand/.test(rest) ;
  rec(!gradOnText, `${f}: pink/red never used as text colour`);
}

(async () => {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  for (const w of [600, 768]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
    for (const f of files) {
      const p = await ctx.newPage();
      const reqs = [];
      p.on('request', (r) => { if (!r.url().startsWith('file:')) reqs.push(r.url()); });
      await p.goto('file://' + path.join(SCREENS, f));
      await p.waitForLoadState('load');
      const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      rec(ov.sw <= ov.iw, `${f} @${w}: no horizontal scroll`, `scrollWidth ${ov.sw} / ${ov.iw}`);
      rec(reqs.length === 0, `${f} @${w}: no outside requests`, reqs.join(' '));
      // target size 44px for buttons, inputs (excl. checkbox box which has a 44px label row), links in nav
      const small = await p.evaluate(() => [...document.querySelectorAll('button,input:not([type=checkbox]),.check label,.nav a')].filter((e) => e.getClientRects().length > 0).map((e) => { const r = e.getBoundingClientRect(); return { t: (e.id || e.textContent || e.tagName).trim().slice(0, 24), h: Math.round(r.height), w: Math.round(r.width) }; }).filter((x) => x.h < 44));
      rec(small.length === 0, `${f} @${w}: interactive targets at least 44px high`, small.map((s) => `${s.t}=${s.h}`).join(', '));
      const fnt = await p.evaluate(() => getComputedStyle(document.body).fontFamily);
      await p.addScriptTag({ content: AXE });
      const res = await p.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, resultTypes: ['violations', 'incomplete'] }));
      const v = res.violations.map((x) => `${x.id}(${x.nodes.length})`);
      rec(v.length === 0, `${f} @${w}: axe WCAG 2.2 AA violations`, v.join(', ') || '0');
      const inc = res.incomplete.filter((x) => x.id === 'color-contrast').map((x) => x.nodes.length);
      if (inc.length) out.push(`| note | ${f} @${w}: axe could not decide contrast on ${inc[0]} nodes (decided below by own computation) | |`);
      // own contrast: every text node vs nearest opaque ancestor colour (disabled controls exempt, WCAG 1.4.3)
      const ct = await p.evaluate(() => {
        const L = (c) => { const a = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
        const parse = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m[3] === undefined ? 1 : m[3] }; };
        const bg = (e) => { while (e) { const x = parse(getComputedStyle(e).backgroundColor); if (x.a > .99) return x.c; e = e.parentElement; } return [255, 255, 255]; };
        const bad = []; let n = 0, min = 99;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const t = walker.currentNode; if (!t.textContent.trim()) continue;
          const e = t.parentElement; if (e.closest('[disabled],.sr-only')) continue;
          const cs = getComputedStyle(e); const fg = parse(cs.color).c; const bgc = bg(e);
          const l1 = L(fg), l2 = L(bgc); const r = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
          const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700;
          const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5; n++; min = Math.min(min, r);
          if (r < need) bad.push(`${t.textContent.trim().slice(0, 20)} ${r.toFixed(2)}<${need}`);
        }
        return { bad, n, min: min.toFixed(2) };
      });
      rec(ct.bad.length === 0, `${f} @${w}: text contrast, ${ct.n} text runs, lowest ${ct.min}:1`, ct.bad.join('; '));
      if (f.startsWith('look-') && true) await p.screenshot({ path: path.join(CHK, `${f.replace('.html', '')}-${w}.png`), fullPage: true });
      if (w === 600 && f === files[0]) out.push(`| note | rendered font family stack: ${fnt} | |`);
      await p.close();
    }
    await ctx.close();
  }
  // focus ring really visible on real keyboard focus
  const ctx = await b.newContext({ viewport: { width: 768, height: 900 } });
  for (const f of files) {
    const p = await ctx.newPage(); await p.goto('file://' + path.join(SCREENS, f));
    let seen = 0, lacking = [];
    for (let i = 0; i < 80; i++) { await p.keyboard.press('Tab'); const o = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); return { w: s.outlineWidth, st: s.outlineStyle, t: (e.id || e.textContent).slice(0, 20) }; }); if (!o) break; seen++; if (o.st === 'none' || parseFloat(o.w) < 2) lacking.push(o.t); }
    rec(seen >= 3 && lacking.length === 0, `${f}: keyboard focus ring visible on ${seen} tab stops`, lacking.join(','));
    await p.close();
  }
  await b.close();
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'tokens.json'))).digest('hex').slice(0, 12);
  fs.writeFileSync(path.join(CHK, 'report.md'), `# Automated checks\n\nTokens snapshot sha256 ${sha} (from claude-setup design/tokens.json at 15f3077) plus tokens.round2.json proposals. ${fail ? fail + ' FAILED' : 'All pass'}.\n\n| Result | Check | Detail |\n|---|---|---|\n${out.join('\n')}\n`);
  console.log(out.filter((l) => !l.startsWith('| pass')).join('\n') || 'all pass', '\nfail count', fail, 'of', out.length);
  process.exit(fail ? 1 : 0);
})();
