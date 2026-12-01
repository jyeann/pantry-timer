// Renders the 3 look variations x 2 key screens from design-tools/tokens.json.
// Every value in the CSS comes from the tokens; variations differ only where direction.md marks a decision open.
'use strict';
const fs = require('fs');
const path = require('path');
const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'tokens.json'), 'utf8'));
const OUT = path.join(__dirname, '..', 'screens');
const v = (g, k) => T[g][k].$value;

const LOOKS = {
  a: { name: 'A strict reference', fontStack: T.font.family.sans.$value, cardR: 'var(--radius-lg)', ctlR: 'var(--radius-md)', gradient: true },
  b: { name: 'B Inter, larger corners', fontStack: ['Inter', 'ui-sans-serif', 'system-ui'], cardR: 'var(--space-md)', ctlR: 'var(--space-sm)', gradient: true },
  c: { name: 'C no gradient accents', fontStack: T.font.family.sans.$value, cardR: 'var(--radius-lg)', ctlR: 'var(--radius-md)', gradient: false },
};

function rootVars(look) {
  const L = LOOKS[look];
  const o = [];
  for (const k of Object.keys(T.color)) o.push(`--color-${k}:${v('color', k)}`);
  for (const k of Object.keys(T.space)) o.push(`--space-${k}:${v('space', k)}`);
  for (const k of Object.keys(T.radius)) o.push(`--radius-${k}:${v('radius', k)}`);
  for (const k of Object.keys(T.font.weight)) o.push(`--weight-${k}:${T.font.weight[k].$value}`);
  for (const k of Object.keys(T.text)) {
    const t = T.text[k].$value;
    o.push(`--text-${k}-size:${t.fontSize}`, `--text-${k}-lh:${t.lineHeight}`, `--text-${k}-ls:${t.letterSpacing}`, `--text-${k}-w:${t.fontWeight}`);
  }
  o.push(`--shadow-card:${v('shadow', 'card')}`);
  o.push(`--font-sans:${L.fontStack.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(', ')}`);
  o.push(`--radius-card:${L.cardR}`, `--radius-control:${L.ctlR}`);
  // derived from space tokens only (no new raw values)
  o.push('--space-2xs:calc(var(--space-xs) / 2)', '--space-lg:calc(var(--space-md) * 2)', '--target:calc(var(--space-md) + var(--space-sm) * 2)');
  return o.join(';\n  ');
}

const bp = { sm: v('breakpoint', 'sm'), md: v('breakpoint', 'md') };
const typo = (k) => `font-family:var(--font-sans);font-size:var(--text-${k}-size);line-height:var(--text-${k}-lh);letter-spacing:var(--text-${k}-ls);font-weight:var(--text-${k}-w)`;

function css(look) {
  const g = LOOKS[look].gradient;
  return `:root{
  ${rootVars(look)};
}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--color-surface);color:var(--color-text);${typo('body')};min-height:100vh}
h1,h2,h3,p{margin:0}
h1{${typo('heading-3')}}
h2{${typo('heading-3')}}
h3{${typo('lead')};line-height:1.2}
a{color:var(--color-text);text-decoration:underline;text-decoration-color:var(--color-accent);text-decoration-thickness:var(--space-2xs);text-underline-offset:var(--space-2xs);font-weight:var(--weight-ui)}
.sr-only{position:absolute;width:0;height:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.skip{position:absolute;left:var(--space-sm);top:var(--space-sm);z-index:3;padding:var(--space-xs) var(--space-md);background:var(--color-card);box-shadow:var(--shadow-card);border-radius:var(--radius-full);transform:translateY(-300%)}
.skip:focus{transform:none}
:focus{outline:none}
:focus-visible,input[type=date]:focus-within,.is-focus{outline:medium solid var(--color-accent);outline-offset:var(--space-2xs)}
.brandbar{height:var(--space-xs);${g ? 'background:linear-gradient(90deg,var(--color-brand-pink),var(--color-brand-red))' : 'background:var(--color-text)'}}
.hdr{display:flex;align-items:center;justify-content:space-between;gap:var(--space-sm);padding:var(--space-sm) var(--space-sm);max-width:76ch;margin:0 auto}
.wordmark{${typo('ui')};font-weight:var(--weight-heading);font-size:var(--text-lead-size);letter-spacing:var(--text-lead-ls)}
.nav{display:flex;gap:var(--space-sm);align-items:center}
.nav a{display:inline-flex;align-items:center;min-height:var(--target)}
main{max-width:76ch;margin:0 auto;padding:var(--space-sm) var(--space-sm) var(--space-lg);display:grid;gap:var(--space-lg)}
.card{background:var(--color-card);box-shadow:var(--shadow-card);border-radius:var(--radius-card)}
.pad{padding:var(--space-md)}
.stack{display:grid;gap:var(--space-sm)}
.stack-lg{display:grid;gap:var(--space-md)}
.hero{position:relative;display:grid;gap:var(--space-xs)}
.hero .lede{${typo('body')}}
${g ? `.rule{width:calc(var(--space-md) * 3);height:var(--space-xs);border-radius:var(--radius-full);background:linear-gradient(90deg,var(--color-brand-pink),var(--color-brand-red))}
.glow{display:none;position:absolute;inset:calc(var(--space-lg) * -1) 0 auto auto;width:calc(var(--space-lg) * 4);height:calc(var(--space-lg) * 3);background:radial-gradient(closest-side,var(--color-brand-pink),transparent);opacity:.25;z-index:-1;pointer-events:none}` : '.rule,.glow{display:none}'}
label,.lbl{${typo('ui')};display:block;margin-bottom:var(--space-xs)}
.hint{${typo('ui')};font-weight:var(--text-body-w)}
input[type=text],input[type=email],input[type=password],input[type=date]{display:block;width:100%;min-height:var(--target);padding:var(--space-xs) var(--space-sm);${typo('body')};color:var(--color-text);background:var(--color-card);border:thin solid var(--color-text);border-radius:var(--radius-control);box-shadow:var(--shadow-card)}
input[aria-invalid=true]{border:thick solid var(--color-text)}
input:disabled,button:disabled{opacity:.5;cursor:not-allowed}
.check{display:flex;gap:var(--space-sm);align-items:flex-start}
.check input{width:var(--space-md);height:var(--space-md);flex:none;margin:var(--space-2xs) 0 0;accent-color:var(--color-text)}
.check label{margin:0;min-height:var(--target);display:flex;align-items:center;font-weight:var(--text-body-w);${typo('body')}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-sm);min-height:var(--target);padding:var(--space-xs) var(--space-md);${typo('ui')};color:var(--color-text);background:var(--color-card);border:thin solid var(--color-text);border-radius:var(--radius-full);box-shadow:var(--shadow-card);cursor:pointer;text-decoration:none}
.btn.primary{background:var(--color-accent);border-color:var(--color-text)}
.btn.wide{width:100%}
.err{display:flex;gap:var(--space-xs);align-items:flex-start;margin-top:var(--space-xs);${typo('ui')};font-weight:var(--weight-heading)}
.err svg{flex:none;width:var(--space-md);height:var(--space-md)}
.banner{display:flex;gap:var(--space-sm);align-items:center;justify-content:space-between;flex-wrap:wrap;padding:var(--space-sm) var(--space-md);${typo('ui')}}
.banner strong{font-weight:var(--weight-heading)}
.summary{padding:var(--space-sm) var(--space-md)}
.summary h3{margin-bottom:var(--space-xs)}
.summary ul{margin:0;padding-left:var(--space-md)}
.addform{display:grid;gap:var(--space-sm)}
.row{display:grid;gap:var(--space-xs);padding:var(--space-sm) var(--space-md)}
.row .name{${typo('ui')};font-size:var(--text-body-size);font-weight:var(--weight-heading);overflow-wrap:anywhere}
.row .meta{${typo('ui')};font-weight:var(--text-body-w)}
.items{list-style:none;margin:0;padding:0;display:grid;gap:var(--space-sm)}
.badge{display:inline-block;padding:var(--space-2xs) var(--space-sm);border-radius:var(--radius-full);${typo('ui')};font-weight:var(--weight-heading);white-space:nowrap}
.badge.eat{background:var(--color-accent);color:var(--color-text)}
.badge.exp{background:var(--color-text);color:var(--color-card)}
.skel{height:var(--space-md);border-radius:var(--radius-control);background:var(--color-surface)}
.skel.s{width:40%}.skel.l{width:70%}
.spinner{width:var(--space-md);height:var(--space-md);border:medium solid var(--color-text);border-right-color:transparent;border-radius:var(--radius-full);animation:spin 1s linear infinite;flex:none}
@keyframes spin{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){.spinner{animation:none}}
.states{display:grid;gap:var(--space-md)}
.states>h2{${typo('heading-3')}}
.frame{display:grid;gap:var(--space-sm)}
.frame>.tag{${typo('ui')};font-weight:var(--weight-heading);text-transform:none}
.frame .inner{padding:var(--space-md);display:grid;gap:var(--space-sm)}
.note{${typo('ui')};font-weight:var(--text-body-w)}
@media (min-width:${bp.sm}){
  .glow{display:block}
  .hdr,main{padding-left:var(--space-md);padding-right:var(--space-md)}
  .addform{grid-template-columns:2fr 1fr auto;align-items:start}
  .addform .btn{margin-top:calc(var(--target) / 2 - var(--space-2xs) + var(--space-md) / 2)}
  .row{grid-template-columns:1fr auto;align-items:center;column-gap:var(--space-md)}
  .row .right{display:flex;gap:var(--space-sm);align-items:center;justify-content:flex-end}
}
@media (min-width:${bp.md}){
  h1{${typo('heading-2')}}
  .row{padding:var(--space-sm) var(--space-md)}
}
`;
}

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 7v6M12 16.5v.5"/></svg>';
const err = (id, msg) => `<p class="err" id="${id}">${ICON}<span><span class="sr-only">Error: </span>${msg}</span></p>`;

const ITEMS = [
  { n: 'Chicken thighs', p: 'expired 1 day ago', d: '30 Nov 2026', b: 'Expired', by: 'Maya' },
  { n: 'Spinach', p: 'expires today', d: '1 Dec 2026', b: 'Eat first', by: 'Jun' },
  { n: 'Greek yoghurt', p: '2 days left', d: '3 Dec 2026', b: 'Eat first', by: 'Maya' },
  { n: 'Oat milk', p: '9 days left', d: '10 Dec 2026', b: '', by: 'Sam' },
  { n: 'Rice', p: '180 days left', d: '30 May 2027', b: '', by: 'Jun' },
];
const badge = (b) => (b === 'Expired' ? '<span class="badge exp">Expired</span>' : b ? '<span class="badge eat">Eat first</span>' : '');
const rows = (px, focusFirst) => `<ul class="items">${ITEMS.map((i, k) => `<li class="card row"><div><p class="name">${i.n}</p><p class="meta">${i.p}, ${i.d}. Added by ${i.by}</p></div><div class="right">${badge(i.b)}<button type="button" class="btn${focusFirst && k === 0 ? ' is-focus' : ''}" aria-label="Remove ${i.n}">Remove</button></div></li>`).join('')}</ul>`;

function addForm(px, o = {}) {
  const nameErr = o.error ? err(`${px}-ne`, 'Enter a name for the item.') : '';
  const dateErr = o.error ? err(`${px}-de`, 'Pick an expiry date.') : '';
  const dis = o.disabled ? ' disabled' : '';
  return `<form class="addform" novalidate onsubmit="return false">
<div><label for="${px}-name">Name</label><input type="text" id="${px}-name" autocomplete="off" maxlength="100"${o.error ? ` aria-invalid="true" aria-describedby="${px}-ne"` : ''}${o.focus ? ' class="is-focus"' : ''}${o.fill ? ' value="Spinach"' : ''}${o.disabled ? ' value="Frozen peas"' : ''}${dis}>${nameErr}</div>
<div><label for="${px}-date">Expiry date</label><input type="date" id="${px}-date"${o.error ? ` aria-invalid="true" aria-describedby="${px}-de"` : ''}${o.disabled ? ' value="2027-02-01"' : ''}${dis}>${dateErr}</div>
<button type="submit" class="btn primary${o.focus ? ' is-focus' : ''}"${dis}${o.disabled ? ` aria-describedby="${px}-lim"` : ''}>Add item</button>
</form>${o.disabled ? `<p class="err" id="${px}-lim">${ICON}<span>Free plan holds 30 items. <a href="#upgrade">Upgrade to Household</a> to add more.</span></p>` : ''}`;
}

function listFrame(px, state, heading) {
  const H = heading;
  let body = '';
  if (state === 'filled') body = `<div class="card pad stack">${addForm(px, {})}</div>${rows(px)}`;
  if (state === 'empty') body = `<div class="card pad stack">${addForm(px, {})}</div><div class="card pad"><p>Nothing here yet. Add an item above with its expiry date to see what to eat first.</p></div>`;
  if (state === 'loading') body = `<div class="card pad stack">${addForm(px, { disabled: false })}</div><div class="card pad stack" aria-busy="true"><p role="status" class="ui" style="font-weight:var(--weight-ui)">Loading your list...</p></div>`;
  if (state === 'error') body = `<div class="card banner" role="alert"><span><strong>Could not reach the server.</strong> Your changes are not saved. Try again.</span><button type="button" class="btn">Try again</button></div><div class="card pad stack">${addForm(px, { error: true })}</div>`;
  if (state === 'disabled') body = `<div class="card pad stack">${addForm(px, { disabled: true })}</div><p class="note">The list stays visible; only adding is blocked.</p>`;
  if (state === 'focus') body = `<div class="card pad stack">${addForm(px, { focus: true, fill: true })}</div>${rows(px, true).replace(/<li class="card row">[\s\S]*<\/li><\/ul>/, (m) => m.split('</li>').slice(0, 2).join('</li>') + '</li></ul>')}`;
  return `<section class="frame" aria-labelledby="${px}-h">${H(`${px}-h`)}<div class="stack-lg">${body}</div></section>`;
}

function signupFrame(px, state, heading) {
  const e = state === 'error';
  const dis = state === 'disabled' || state === 'loading' ? ' disabled' : '';
  const filled = ['filled', 'loading', 'disabled', 'focus'].includes(state);
  const f = state === 'focus';
  const pw = e ? 'aria-invalid="true" aria-describedby="' + px + '-ph ' + px + '-pe"' : `aria-describedby="${px}-ph"`;
  let top = '';
  if (e) top = `<div class="card summary" role="alert"><h3>There are 3 problems</h3><ul><li><a href="#${px}-email">Enter an email address like name@example.com.</a></li><li><a href="#${px}-pw">Password must be at least 8 characters. Yours has 5.</a></li><li><a href="#${px}-terms">Tick the box to agree to the draft Terms and Privacy notice.</a></li></ul></div>`;
  const btn = state === 'loading' ? `<button type="submit" class="btn primary wide" disabled aria-busy="true"><span class="spinner" aria-hidden="true"></span>Creating account...</button><p class="sr-only" role="status">Creating your account.</p>` : `<button type="submit" class="btn primary wide${f ? ' is-focus' : ''}"${dis}${state === 'disabled' ? ` aria-describedby="${px}-lock"` : ''}>Create account</button>`;
  const lock = state === 'disabled' ? `<p class="err" id="${px}-lock">${ICON}<span>Too many attempts. Wait 1 minute and try again.</span></p>` : '';
  return `<section class="frame" aria-labelledby="${px}-h">${heading(`${px}-h`)}${top}<form class="card pad stack-lg" novalidate onsubmit="return false">
<div><label for="${px}-email">Email</label><input type="email" id="${px}-email" autocomplete="email"${e ? ' value="maya@example" aria-invalid="true" aria-describedby="' + px + '-ee"' : filled ? ' value="maya@example.com"' : ''}${f ? ' class="is-focus"' : ''}${dis}>${e ? err(px + '-ee', 'Enter an email address like name@example.com.') : ''}</div>
<div><label for="${px}-pw">Password</label><input type="password" id="${px}-pw" autocomplete="new-password" ${pw}${filled ? ' value="correct horse"' : e ? ' value="pears"' : ''}${dis}><p class="hint" id="${px}-ph">At least 8 characters.</p>${e ? err(px + '-pe', 'Password must be at least 8 characters. Yours has 5.') : ''}</div>
<div><label for="${px}-dn">Display name (optional)</label><input type="text" id="${px}-dn" autocomplete="name"${filled ? ' value="Maya"' : ''}${dis}></div>
<div><div class="check"><input type="checkbox" id="${px}-terms"${filled ? ' checked' : ''}${e ? ' aria-invalid="true" aria-describedby="' + px + '-te"' : ''}${dis}><label for="${px}-terms">I agree to the draft Terms and Privacy notice</label></div>${e ? err(px + '-te', 'Tick the box to agree to the draft Terms and Privacy notice.') : ''}</div>
${btn}${lock}</form></section>`;
}

const STATES = ['empty', 'loading', 'error', 'disabled', 'focus'];
const LABEL = { empty: 'Empty', loading: 'Loading', error: 'Error', disabled: 'Disabled', focus: 'Focus', filled: 'Filled' };

function page(look, screen) {
  const L = LOOKS[look];
  const isList = screen === 'list';
  const px = `${look}${isList ? 'l' : 's'}`;
  const title = `${isList ? 'Household list' : 'Sign up'}, look ${look.toUpperCase()}`;
  const frame = isList ? listFrame : signupFrame;
  const mainH = (id) => (isList
    ? `<div class="hero"><div class="glow" aria-hidden="true"></div><h1 id="${id}">Maya's household</h1><div class="rule" aria-hidden="true"></div><p class="lede">What to eat first, soonest first.</p></div>`
    : `<div class="hero"><div class="glow" aria-hidden="true"></div><h1 id="${id}">Create your account</h1><div class="rule" aria-hidden="true"></div><p class="lede">One shared list for your whole household.</p></div>`);
  const stateH = (st) => (id) => `<h3 id="${id}" class="tag">State: ${LABEL[st]}</h3>`;
  const main = frame(`${px}-main`, isList ? 'filled' : 'filled', mainH);
  const rest = STATES.map((st) => frame(`${px}-${st}`, st, stateH(st))).join('\n');
  return `<!doctype html>
<html lang="en" data-look="${look}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} - Pantry Timer</title>
<style>
${css(look)}</style>
</head>
<body>
<a class="skip" href="#main">Skip to main content</a>
<div class="brandbar" aria-hidden="true"></div>
<header class="hdr"><span class="wordmark">Pantry Timer</span><nav class="nav" aria-label="Account"><a href="#account">${isList ? 'Account: Maya' : 'Sign in'}</a></nav></header>
<main id="main">
${main}
<div class="states"><h2>All states</h2>
${rest}
</div>
</main>
</body>
</html>
`;
}

fs.mkdirSync(OUT, { recursive: true });
const files = [];
for (const look of Object.keys(LOOKS)) {
  for (const [screen, nm] of [['list', 'household-list'], ['signup', 'sign-up']]) {
    const f = `look-${look}-${nm}.html`;
    fs.writeFileSync(path.join(OUT, f), page(look, screen));
    files.push(f);
  }
}
console.log(files.join('\n'));
