// Renders the 3 look variations x 2 key screens from design-tools/tokens.json.
// Every value in the CSS comes from the tokens; variations differ only where direction.md marks a decision open.
'use strict';
const fs = require('fs');
const path = require('path');
const T = JSON.parse(fs.readFileSync(path.join(__dirname, 'tokens.json'), 'utf8'));
const R2 = JSON.parse(fs.readFileSync(path.join(__dirname, 'tokens.round2.json'), 'utf8'));
for (const g of ['color', 'radius', 'shadow']) Object.assign(T[g], R2[g]);
const OUT = path.join(__dirname, '..', 'screens', 'all-pages');
const v = (g, k) => T[g][k].$value;

const LOOKS = {
  a: { name: 'A measured reference', fontStack: T.font.family.sans.$value, cardR: 'var(--radius-card)', ctlR: 'var(--radius-control)', gradient: true },
  b: { name: 'B Inter, larger corners', fontStack: ['Inter', 'ui-sans-serif', 'system-ui'], cardR: 'var(--radius-card-lg)', ctlR: 'var(--radius-control-lg)', gradient: true },
  c: { name: 'C no gradient accents', fontStack: T.font.family.sans.$value, cardR: 'var(--radius-card)', ctlR: 'var(--radius-control)', gradient: false },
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
  o.push(`--shadow-card:${v('shadow', 'card')}`, `--shadow-float:${v('shadow', 'float')}`);
  o.push(`--font-sans:${L.fontStack.map((f) => (/\s/.test(f) ? `"${f}"` : f)).join(', ')}`);
  o.push(`--r-card:${L.cardR}`, `--r-control:${L.ctlR}`);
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
h1,h2,h3,p,label,li,a{margin:0;overflow-wrap:anywhere}
h1{${typo('heading-3')};text-align:center}
h2{${typo('heading-3')}}
h3{${typo('lead')};line-height:1.2}
a{color:var(--color-text);text-decoration:underline;text-underline-offset:var(--space-2xs);font-weight:var(--weight-ui)}
.sr-only{position:absolute;width:0;height:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.skip{position:absolute;left:var(--space-sm);top:var(--space-sm);z-index:3;padding:var(--space-xs) var(--space-md);background:var(--color-card);box-shadow:var(--shadow-card);border-radius:var(--radius-full);transform:translateY(-300%)}
.skip:focus{transform:none}
:focus{outline:none}
:focus-visible,input[type=date]:focus-within,.is-focus{outline:medium solid var(--color-accent);outline-offset:var(--space-2xs)}
.hdr{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-sm);padding:var(--space-sm);max-width:96ch;margin:0 auto}
.wordmark{display:inline-flex;align-items:center;gap:var(--space-xs);font-family:var(--font-sans);font-size:var(--text-lead-size);letter-spacing:var(--text-lead-ls);font-weight:var(--weight-heading)}
.mark{width:var(--space-md);height:var(--space-md);border-radius:var(--radius-full);${g ? 'background:linear-gradient(135deg,var(--color-brand-pink),var(--color-brand-red))' : 'background:var(--color-text)'}}
main{max-width:64ch;margin:0 auto;padding:var(--space-lg) var(--space-sm) var(--space-lg);display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-lg)}
main *,.frame{min-width:0}
.card{background:var(--color-card);box-shadow:var(--shadow-card);border-radius:var(--r-control)}
.card.big{box-shadow:var(--shadow-float);border-radius:var(--r-card)}
.pad{padding:var(--space-md)}
.stack{display:grid;gap:var(--space-sm)}
.stack-lg{display:grid;gap:var(--space-md)}
.hero{display:grid;gap:var(--space-sm);justify-items:center;text-align:center}
.lede{${typo('body')};color:var(--color-text-muted)}
label,.lbl{${typo('ui')};display:block;margin-bottom:var(--space-xs)}
.hint{${typo('ui')};font-weight:var(--text-body-w);color:var(--color-text-muted);margin-top:var(--space-xs)}
input[type=text],input[type=email],input[type=password],input[type=number],input[type=date]{display:block;width:100%;min-height:var(--target);padding:var(--space-xs) var(--space-sm);${typo('body')};color:var(--color-text);background:var(--color-card);border:thin solid var(--color-text-muted);border-radius:var(--r-control)}
input[aria-invalid=true]{border:thick solid var(--color-text)}
input:disabled,button:disabled{opacity:.5;cursor:not-allowed}
.check{display:flex;gap:var(--space-sm);align-items:flex-start}
.check input{width:var(--space-md);height:var(--space-md);flex:none;margin:var(--space-2xs) 0 0;accent-color:var(--color-text)}
.check label{margin:0;min-height:var(--target);display:flex;align-items:center;font-weight:var(--text-body-w);${typo('body')}}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-sm);min-height:var(--target);padding:var(--space-xs) var(--space-md);${typo('ui')};color:var(--color-text);background:var(--color-card);border:thin solid var(--color-text-muted);border-radius:var(--radius-full);cursor:pointer;text-decoration:none}
.btn.primary{background:var(--color-text);color:var(--color-card);border-color:var(--color-text)}
.btn.wide{width:100%}
.err{display:flex;gap:var(--space-xs);align-items:flex-start;margin-top:var(--space-xs);${typo('ui')};font-weight:var(--weight-heading)}
.err svg{flex:none;width:var(--space-md);height:var(--space-md)}
.banner{display:flex;gap:var(--space-sm);align-items:center;justify-content:space-between;flex-wrap:wrap;padding:var(--space-sm) var(--space-md);${typo('ui')}}
.banner strong{font-weight:var(--weight-heading)}
.summary{padding:var(--space-sm) var(--space-md)}
.summary h3{margin-bottom:var(--space-xs)}
.summary ul{margin:0;padding-left:var(--space-md)}
.summary a{display:inline-block;min-height:var(--space-lg);padding-top:var(--space-2xs)}
button[aria-disabled=true]{opacity:.5;cursor:not-allowed}
.addform{display:flex;flex-wrap:wrap;gap:var(--space-sm);align-items:flex-start}
.addform>div{flex:2 1 12em;min-width:0}
.addform>div:nth-child(2){flex:1 1 10em}
.addform>.btn{flex:none}
.row{display:grid;gap:var(--space-xs);padding:var(--space-sm) var(--space-md)}
.row .name{${typo('ui')};font-size:var(--text-body-size);font-weight:var(--weight-heading);overflow-wrap:anywhere}
.row .meta{${typo('ui')};font-weight:var(--text-body-w);color:var(--color-text-muted)}
.items{list-style:none;margin:0;padding:0;display:grid;gap:var(--space-sm)}
.badge{display:inline-block;padding:var(--space-2xs) var(--space-sm);border-radius:var(--radius-full);${typo('ui')};font-weight:var(--weight-heading);white-space:nowrap}
.badge.eat{background:var(--color-accent);color:var(--color-text)}
.badge.exp{background:var(--color-text);color:var(--color-card)}
.spinner{width:var(--space-md);height:var(--space-md);border:medium solid var(--color-card);border-right-color:transparent;border-radius:var(--radius-full);animation:spin 1s linear infinite;flex:none}
@keyframes spin{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){.spinner{animation:none}}
.states{display:grid;gap:var(--space-md)}
.states>h2{${typo('heading-3')}}
.frame{display:grid;gap:var(--space-sm)}
.frame>.tag{${typo('ui')};font-weight:var(--weight-heading)}
.note{${typo('ui')};font-weight:var(--text-body-w);color:var(--color-text-muted)}
@media (min-width:${bp.sm}){
  .hdr,main{padding-left:var(--space-md);padding-right:var(--space-md)}
  .addform .btn{margin-top:calc(var(--text-ui-size) * var(--text-ui-lh) + var(--space-xs))}
  .row{grid-template-columns:1fr auto;align-items:center;column-gap:var(--space-md)}
  .row .right{display:flex;gap:var(--space-sm);align-items:center;justify-content:flex-end}
}
@media (min-width:${bp.md}){
  h1{${typo('heading-2')};text-align:center}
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
const rows = (px, focusFirst) => `<ul class="items">${ITEMS.map((i, k) => `<li class="card row"><div><p class="name">${i.n}</p><p class="meta">${i.p}. Expiry date: ${i.d}. Added by ${i.by}</p></div><div class="right">${badge(i.b)}<button type="button" class="btn" aria-label="Edit ${i.n}">Edit</button><button type="button" class="btn${focusFirst && k === 0 ? ' is-focus' : ''}" aria-label="Remove ${i.n}">Remove</button></div></li>`).join('')}</ul>`;

function addForm(px, o = {}) {
  const nameErr = o.error ? err(`${px}-ne`, 'Enter a name for the item.') : '';
  const dateErr = o.error ? err(`${px}-de`, 'Pick an expiry date.') : '';
  const dis = o.disabled ? ' disabled' : '';
  return `<form class="addform" novalidate onsubmit="return false">
<div><label for="${px}-name">Name</label><input type="text" id="${px}-name" autocomplete="off" maxlength="100"${o.error ? ` aria-invalid="true" aria-describedby="${px}-ne"` : ''}${o.focus ? ' class="is-focus"' : ''}${o.fill ? ' value="Spinach"' : ''}${o.disabled ? ' value="Frozen peas"' : ''}>${nameErr}</div>
<div><label for="${px}-date">Expiry date</label><input type="date" id="${px}-date"${o.error ? ` aria-invalid="true" aria-describedby="${px}-de"` : ''}${o.disabled ? ' value="2027-02-01"' : ''}>${dateErr}</div>
<button type="submit" class="btn primary${o.focus ? ' is-focus' : ''}"${o.disabled ? ` aria-disabled="true" aria-describedby="${px}-lim"` : ''}>Add item</button>
</form>${o.disabled ? `<p class="err" id="${px}-lim">${ICON}<span>Your Free plan holds 30 items. Remove one, or upgrade to Household for unlimited items. <a href="#upgrade">Upgrade to Household</a></span></p>` : ''}`;
}

function listFrame(px, state, heading) {
  const H = heading;
  let body = '';
  if (state === 'filled') body = `<div class="card big pad stack">${addForm(px, {})}</div>${rows(px)}`;
  if (state === 'empty') body = `<div class="card big pad stack">${addForm(px, {})}</div><div class="card pad"><p>Nothing here yet. Add an item above with its expiry date to see what to eat first.</p></div>`;
  if (state === 'loading') body = `<div class="card big pad stack">${addForm(px, { disabled: false })}</div><div class="card pad stack" aria-busy="true"><p role="status" class="ui" style="font-weight:var(--weight-ui)">Loading your list...</p></div>`;
  if (state === 'error') body = `<div class="card banner" role="alert"><span><strong>Could not reach the server.</strong> Your changes are not saved. Try again.</span><button type="button" class="btn">Try again</button></div><div class="card big pad stack">${addForm(px, { error: true })}</div>`;
  if (state === 'disabled') body = `<div class="card big pad stack">${addForm(px, { disabled: true })}</div><p class="note">The list stays visible; only adding is blocked.</p>`;
  if (state === 'focus') body = `<div class="card big pad stack">${addForm(px, { focus: true, fill: true })}</div>${rows(px, true).replace(/<li class="card row">[\s\S]*<\/li><\/ul>/, (m) => m.split('</li>').slice(0, 2).join('</li>') + '</li></ul>')}`;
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
  const btn = state === 'loading' ? `<button type="submit" class="btn primary wide" disabled aria-busy="true"><span class="spinner" aria-hidden="true"></span>Creating account...</button><p class="sr-only" role="status">Creating your account.</p>` : `<button type="submit" class="btn primary wide${f ? ' is-focus' : ''}"${state === 'disabled' ? ` aria-disabled="true" aria-describedby="${px}-lock"` : dis}>Create account</button>`;
  const lock = state === 'disabled' ? `<p class="err" id="${px}-lock" role="status">${ICON}<span>Too many attempts. Wait 1 minute and try again.</span></p>` : '';
  return `<section class="frame" aria-labelledby="${px}-h">${heading(`${px}-h`)}${top}<form class="card big pad stack-lg" novalidate onsubmit="return false">
<div><label for="${px}-email">Email</label><input type="email" id="${px}-email" autocomplete="email"${e ? ' value="maya@example" aria-invalid="true" aria-describedby="' + px + '-ee"' : filled ? ' value="maya@example.com"' : ''}${f ? ' class="is-focus"' : ''}${dis}>${e ? err(px + '-ee', 'Enter an email address like name@example.com.') : ''}</div>
<div><label for="${px}-pw">Password</label><input type="password" id="${px}-pw" autocomplete="new-password" ${pw}${filled ? ' value="correct horse"' : e ? ' value="pears"' : ''}${dis}><p class="hint" id="${px}-ph">At least 8 characters.</p>${e ? err(px + '-pe', 'Password must be at least 8 characters. Yours has 5.') : ''}</div>
<div><label for="${px}-dn">Display name (optional)</label><input type="text" id="${px}-dn" autocomplete="name"${filled ? ' value="Maya"' : ''}${dis}></div>
<div><div class="check"><input type="checkbox" id="${px}-terms"${filled ? ' checked' : ''}${e ? ' aria-invalid="true" aria-describedby="' + px + '-te"' : ''}${dis}><label for="${px}-terms">I agree to the draft Terms and Privacy notice</label></div>${e ? err(px + '-te', 'Tick the box to agree to the draft Terms and Privacy notice.') : ''}</div>
${btn}${lock}</form></section>`;
}


// ============ all-pages (look A only) ============
const EXTRA = `
h4{${typo('lead')};line-height:1.2;margin:0 0 var(--space-xs)}
.display{font-size:var(--text-heading-2-size)}
.lede{max-width:48ch}
.withbtn{display:flex;gap:var(--space-sm);align-items:center;flex-wrap:wrap}
.withbtn input{flex:1 1 10em}
.subnav{display:flex;flex-wrap:wrap;gap:var(--space-xs);justify-content:center;list-style:none;margin:0;padding:0}
.subnav a{display:inline-flex;align-items:center;min-height:var(--target);padding:var(--space-xs) var(--space-md);border-radius:var(--radius-full);text-decoration:none;font-weight:var(--weight-ui);background:var(--color-card);border:thin solid var(--color-text-muted)}
.subnav a[aria-current=page]{background:var(--color-text);color:var(--color-card);border-color:var(--color-text)}
.devbar{background:var(--color-text);color:var(--color-card);text-align:center;padding:var(--space-xs) var(--space-sm);${typo('ui')}}
.devbar a{color:var(--color-card)}
.foot{max-width:96ch;margin:0 auto;padding:var(--space-md) var(--space-sm) var(--space-lg);display:flex;flex-wrap:wrap;gap:var(--space-sm) var(--space-md);align-items:center;justify-content:center;${typo('ui')};color:var(--color-text-muted)}
.foot a{color:var(--color-text);display:inline-flex;align-items:center;min-height:var(--target)}
.tag-test{padding:var(--space-2xs) var(--space-sm);border-radius:var(--radius-full);background:var(--color-text);color:var(--color-card);font-weight:var(--weight-heading)}
.grid{display:grid;gap:var(--space-sm)}
p>a:only-child{display:inline-flex;align-items:center;min-height:var(--target)}
.price{${typo('heading-3')}}
.ticks{margin:0;padding-left:var(--space-md)}
.notice{padding:var(--space-sm) var(--space-md);${typo('ui')}}
.notice.strong{border:medium solid var(--color-text)}
.switch{display:inline-flex;align-items:center;gap:var(--space-sm);min-height:var(--target);background:none;border:0;padding:0;cursor:pointer;color:var(--color-text);${typo('ui')}}
.track{display:inline-block;width:calc(var(--space-md) * 2);height:var(--space-md);border-radius:var(--radius-full);background:var(--color-card);border:medium solid var(--color-text);position:relative}
.track::after{content:"";position:absolute;top:0;left:0;width:calc(var(--space-md) - var(--space-xs) * 2 + var(--space-2xs));height:calc(var(--space-md) - var(--space-xs) * 2 + var(--space-2xs));margin:var(--space-2xs);border-radius:var(--radius-full);background:var(--color-text)}
.switch[aria-checked=true] .track{background:var(--color-text)}
.switch[aria-checked=true] .track::after{left:var(--space-md);background:var(--color-card)}
.mem{container-type:inline-size}
.tblwrap{overflow-x:auto;display:none}
.tbl{width:100%;border-collapse:collapse}
.tbl caption{text-align:left;font-weight:var(--weight-heading);padding-bottom:var(--space-sm)}
.tbl th,.tbl td{text-align:left;padding:var(--space-sm);border-bottom:thin solid var(--color-text-muted)}
@container (min-width:34em){.tblwrap{display:block}.cards{display:none}}
.dialog{padding:var(--space-md);display:grid;gap:var(--space-sm)}
.actions{display:flex;flex-wrap:wrap;gap:var(--space-sm)}
.btn[aria-busy=true]:disabled{opacity:1}
.danger{border:thick solid var(--color-text)}
.item-long{overflow-wrap:anywhere}
`;

const btn = (t, o = {}) => {
  const cls = ['btn']; if (o.primary) cls.push('primary'); if (o.wide) cls.push('wide'); if (o.focus) cls.push('is-focus');
  if (o.href) return `<a class="${cls.join(' ')}" href="${o.href}">${t}</a>`;
  const at = []; if (o.disabled) at.push('disabled'); if (o.spin) at.push('aria-busy="true"'); if (o.aria) at.push(o.aria); if (o.label) at.push(`aria-label="${o.label}"`); if (o.desc) at.push(`aria-describedby="${o.desc}"`);
  return `<button type="${o.type || 'button'}" class="${cls.join(' ')}" ${at.join(' ')}>${o.spin ? '<span class="spinner" aria-hidden="true"></span>' : ''}${t}</button>`;
};
const field = (p, name, label, o = {}) => {
  const id = `${p}-${name}`; const eid = o.error ? `${id}-e` : ''; const hid = o.hint ? `${id}-h` : '';
  const desc = [hid, eid].filter(Boolean).join(' ');
  const input = `<input type="${o.type || 'text'}" id="${id}"${o.value !== undefined ? ` value="${o.value}"` : ''}${o.error ? ' aria-invalid="true"' : ''}${desc ? ` aria-describedby="${desc}"` : ''}${o.focus ? ' class="is-focus"' : ''}${o.disabled ? ' disabled' : ''}${o.ro ? ' readonly' : ''}${o.ac ? ` autocomplete="${o.ac}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${(o.type === 'number') ? ' min="1" max="7"' : ''}>`;
  const body = o.show ? `<div class="withbtn">${input}${btn('Show password', { label: `Show password (${label})`, aria: 'aria-pressed="false"', disabled: o.disabled })}</div>` : input;
  return `<div><label for="${id}">${label}</label>${body}${o.hint ? `<p class="hint" id="${hid}">${o.hint}</p>` : ''}${o.error ? err(eid, o.error) : ''}</div>`;
};
const summary = (p, items) => `<div class="card summary" role="alert"><h4>There are ${items.length} problems</h4><ul>${items.map(([f, t]) => `<li><a href="#${p}-${f}">${t}</a></li>`).join('')}</ul></div>`;
const form = (inner) => `<form class="card big pad stack-lg" novalidate onsubmit="return false">${inner}</form>`;
const card = (inner, big) => `<div class="card${big ? ' big' : ''} pad stack">${inner}</div>`;
const note = (t, strong, role) => `<p class="card notice${strong ? ' strong' : ''}"${role ? ` role="${role}"` : ''}>${t}</p>`;
const hero = (h1, lede) => `<div class="hero"><h1>${h1}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div>`;
const sw = (p, on, label, o = {}) => `<button type="button" role="switch" class="switch${o.focus ? ' is-focus' : ''}" aria-checked="${on}" aria-labelledby="${p}-sl"${o.disabled ? ` aria-disabled="true" aria-describedby="${p}-hint"` : ''}><span class="track" aria-hidden="true"></span><span id="${p}-sl">${label} <strong>${on ? 'On' : 'Off'}</strong></span></button>`;
const SUB = (cur) => `<p style="text-align:center"><a href="#app">Back to the list</a></p><nav aria-label="Settings"><ul class="subnav">${[['Household', 'household'], ['Plan', 'plan'], ['Reminders', 'reminders'], ['Account', 'account']].map(([t, k]) => `<li><a href="#${k}"${k === cur ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul></nav>`;
const skel = (p) => `<div class="card pad stack" aria-busy="true"><p>Loading your list...</p></div>`;

// ---- pages ----
const PAGES = [];
const add = (o) => PAGES.push(o);

const planCard = (p, name, price, items, cta, focus) => `<article class="card big pad stack"><h3>${name}</h3><p class="price">${price}</p><ul class="ticks">${items.map((i) => `<li>${i}</li>`).join('')}</ul>${cta ? btn(cta[0], { href: cta[1], primary: cta[2], focus }) : ''}</article>`;
const FREE = ['1 member', 'Up to 30 items', 'No email reminders', 'Export any time'];
const HH = ['Up to 6 members', 'Unlimited items (fair use 1,000)', 'Daily email reminders', 'Export any time'];
add({ file: 'landing', title: 'Know what to eat first', nav: 'out', states: ['Focus'],
  main: (p) => `<div class="hero"><h1 class="display">Know what to eat first, together</h1><p class="lede">One shared list of what expires next, on every phone in your home. No install.</p>${btn('Sign up free', { href: '#signup', primary: true })}</div>
<h2>What you get</h2><ul class="grid" style="list-style:none;margin:0;padding:0"><li class="card pad"><p><strong>One list for the whole household.</strong></p></li><li class="card pad"><p><strong>Reminders before food goes off.</strong></p></li><li class="card pad"><p><strong>Works in any browser.</strong></p></li></ul>
<h2>Plans</h2><div class="grid">${planCard(p, 'Free', '$0', FREE, ['Start free', '#signup'])}${planCard(p, 'Household', '$3 a month (placeholder price)', HH, ['Start free, upgrade later', '#signup?plan=household', true])}</div>`,
  frame: (p, st) => `<div class="hero"><p class="lede">Hero call to action</p>${btn('Sign up free', { href: '#signup', primary: true, focus: true })}</div>${planCard(p, 'Free', '$0', FREE, ['Start free', '#signup'], true)}` });

const signinForm = (p, o = {}) => form(`${field(p, 'email', 'Email', { type: 'email', value: o.email ?? 'maya@example.com', ac: 'email', focus: o.focus, disabled: o.dis })}${field(p, 'pw', 'Password', { type: 'password', value: o.pw ?? 'correct horse', show: true, ac: 'current-password', error: o.error, disabled: o.dis })}${btn(o.btn || 'Sign in', { primary: true, wide: true, type: 'submit', disabled: o.busy, spin: o.busy, aria: o.lock ? 'aria-disabled="true" aria-describedby="' + p + '-lock"' : '' })}${o.lock ? `<p class="err" id="${p}-lock" role="status">${ICON}<span>Too many sign-in attempts. Wait 1 minute and try again. 58 seconds left.</span></p>` : ''}<p><a href="#forgot">Forgot password?</a></p><p>New here? <a href="#signup">Sign up</a></p>`);
add({ file: 'sign-in', title: 'Sign in', nav: 'out', states: ['Error', 'Disabled', 'Loading', 'Focus'],
  main: (p) => `${hero('Sign in', '')}${note('You are signed out.', false, 'status')}${signinForm(p)}`,
  frame: (p, st) => ({ Error: signinForm(p, { error: 'Email or password is not right. Check both, or reset your password.' }), Disabled: signinForm(p, { lock: true }), Loading: signinForm(p, { busy: true, btn: 'Signing in...', dis: true }), Focus: signinForm(p, { focus: true }) })[st] });

const forgotForm = (p, o = {}) => form(`${field(p, 'email', 'Email', { type: 'email', value: o.v ?? '', ac: 'email', error: o.error, focus: o.focus, disabled: o.dis })}${btn(o.btn || 'Send reset link', { primary: true, wide: true, type: 'submit', disabled: o.busy, spin: o.busy })}<p><a href="#signin">Back to sign in</a></p>`);
add({ file: 'forgot-password', title: 'Forgot password', nav: 'out', states: ['Error', 'Sent', 'Loading', 'Focus'],
  main: (p) => `${hero('Forgot your password?', 'Enter your email and we will send a reset link.')}${forgotForm(p)}`,
  frame: (p, st) => ({ Error: forgotForm(p, { v: 'maya@example', error: 'Enter an email address like name@example.com.' }), Sent: card('<p role="status">If an account exists for that email, a reset link is on its way. In this test build, open the Outbox to find it.</p><p><a href="#outbox">Open the Outbox</a></p>', true), Loading: forgotForm(p, { v: 'maya@example.com', busy: true, btn: 'Sending...', dis: true }), Focus: forgotForm(p, { focus: true }) })[st] });

const resetForm = (p, o = {}) => form(`${field(p, 'pw', 'New password', { type: 'password', value: o.a ?? 'a long pass phrase', show: true, ac: 'new-password', hint: 'At least 8 characters.', error: o.e1, focus: o.focus, disabled: o.dis })}${field(p, 'pw2', 'Confirm new password', { type: 'password', value: o.b ?? 'a long pass phrase', show: true, ac: 'new-password', error: o.error, disabled: o.dis })}${btn(o.btn || 'Save new password', { primary: true, wide: true, type: 'submit', disabled: o.busy, spin: o.busy })}`);
add({ file: 'reset-password', title: 'Set a new password', nav: 'out', states: ['Error', 'Too short', 'Expired link', 'Loading', 'Focus'],
  main: (p) => `${hero('Set a new password', '')}${resetForm(p)}`,
  frame: (p, st) => ({ Error: resetForm(p, { b: 'a long pass phrasf', error: 'The two passwords do not match.' }), 'Too short': resetForm(p, { a: 'pears', b: 'pears', e1: 'Password must be at least 8 characters. Yours has 5.' }), 'Expired link': card('<p role="alert">This reset link has already been used or has expired. Ask for a new one.</p><p><a href="#forgot">Send a new reset link</a></p>', true), Loading: resetForm(p, { busy: true, btn: 'Saving...', dis: true }), Focus: resetForm(p, { focus: true }) })[st] });

// sign-up extra context page (invite) is covered by join; sign-up itself is in round2 (look A)
add({ file: 'household-list-more', title: 'Your household list, more states', nav: 'in', states: ['Edit', 'Undo', 'Limit', 'Offline', 'Import limit', 'Focus'],
  main: (p) => `${hero("Maya's household", 'What to eat first, soonest first.')}<p>5 of 30 items (Free plan)</p>${card(`<h2>Bring your saved list?</h2><p>This browser has 4 items from the earlier Pantry Timer. Add them to Maya's household?</p><div class="actions">${btn('Import 4 items', { primary: true })}${btn('Not now')}</div>`, true)}<h2>Add an item</h2><div class="card big pad stack">${addForm(p, {})}</div><h2>What to eat first</h2>${rows(p)}<p class="note">Your list is saved on this Pantry Timer server and shared with your household. Updated just now</p>`,
  frame: (p, st) => ({
    Edit: `<ul class="items"><li class="card pad stack"><form class="addform" novalidate onsubmit="return false">${field(p, 'n', 'Name', { value: 'Spinach' })}${field(p, 'd', 'Expiry date', { type: 'date', value: '2026-12-01' })}<div class="actions">${btn('Save', { primary: true, type: 'submit' })}${btn('Cancel')}</div></form></li></ul>`,
    Undo: `${rows(p).replace(/<li class="card row">[\s\S]*<\/li><\/ul>/, '</ul>')}<div class="card banner" role="status"><span>Removed Oat milk.</span>${btn('Undo')}</div>`,
    Limit: `<p>27 of 30 items (Free plan)</p>${note('3 left on Free. Upgrade for unlimited items.')}<div class="card big pad stack">${addForm(p, { disabled: true })}</div>`,
    Offline: `<div class="card banner" role="alert"><span><strong>Can't reach the Pantry Timer server.</strong> Your last changes may not be saved. We'll keep trying. Adding is paused until the connection is back.</span>${btn('Try again')}</div>`,
    Focus: `<div class="card big pad stack">${addForm(p, { focus: true, fill: true })}</div>${rows(p, true).replace(/<li class="card row">[\s\S]*<\/li><\/ul>/, (m) => m.split('</li>').slice(0, 2).join('</li>') + '</li></ul>')}`,
    'Import limit': card(`<h2>Bring your saved list?</h2><p>Your Free plan holds 30 items. You have 28; only 2 of these 4 fit. Import the first 2 by date, or upgrade to Household.</p><div class="actions">${btn('Import 2 items', { primary: true })}${btn('See plans', { href: '#plan' })}</div>`, true) })[st] });

const members = (p, o = {}) => {
  const M = [['Maya', 'maya@example.com', 'Owner', '1 Dec 2026'], ['Jun', 'jun@example.com', 'Member', '2 Dec 2026'], ['Sam', 'sam@example.com', 'Member', '3 Dec 2026']].slice(0, o.n || 3);
  const act = (m) => m[2] === 'Owner' ? '' : `${btn('Remove', { label: `Remove ${m[0]}` })} ${btn('Make owner', { label: `Make owner, ${m[0]}` })}`;
  return `<section class="mem" aria-labelledby="${p}-mh"><h2 id="${p}-mh">Members (${M.length} of ${o.cap || 6})</h2><div class="tblwrap"><table class="tbl"><caption class="sr-only">Members (${M.length} of ${o.cap || 6})</caption><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Joined</th><th scope="col">Actions</th></tr></thead><tbody>${M.map((m) => `<tr><th scope="row">${m[0]}</th><td>${m[1]}</td><td>${m[2]}</td><td>${m[3]}</td><td>${act(m)}</td></tr>`).join('')}</tbody></table></div><ul class="items cards">${M.map((m) => `<li class="card pad stack"><p class="name"><strong>${m[0]}</strong>, ${m[2]}</p><p class="meta">${m[1]}. Joined ${m[3]}</p><div class="actions">${act(m)}</div></li>`).join('')}</ul></section>`;
};
const invite = (p, o = {}) => o.free ? card('<h2>Invite someone</h2><p>Inviting members needs the Household plan.</p>' + btn('See Household plan', { href: '#plan' }), true)
  : `<section class="card big pad stack" aria-labelledby="${p}-ih"><h2 id="${p}-ih">Invite someone</h2><form class="addform" novalidate onsubmit="return false">${field(p, 'e', 'Email', { type: 'email', value: o.v ?? '', error: o.error, disabled: o.full, focus: o.focus })}${btn('Send invite', { primary: true, type: 'submit', aria: o.full ? 'aria-disabled="true" aria-describedby="' + p + '-full"' : '' })}</form>${o.full ? `<p class="err" id="${p}-full" role="status">${ICON}<span>Household is full.</span></p>` : ''}<h3>Share a link</h3><div class="withbtn"><div style="flex:1 1 12em"><label for="${p}-l">Invite link</label><input type="text" id="${p}-l" readonly value="/join/k3f9-ab27"></div></div><div class="actions">${btn('Copy link')}${btn('Make a new link')}</div><p>Invite code: <span class="sr-only">A B C D - 1 2 3 4</span><span aria-hidden="true">ABCD-1234</span></p><h3>Pending invites</h3><ul class="items"><li class="card pad"><p>lee@example.com ${btn('Cancel', { label: 'Cancel invite for lee@example.com' })}</p></li></ul></section>`;
add({ file: 'settings-household', title: 'Household settings', nav: 'in', states: ['Free', 'Disabled', 'Only member', 'Leave', 'Dialog', 'Make owner dialog', 'Loading', 'Error', 'Focus'],
  main: (p) => `${hero('Household settings', '')}${SUB('household')}${members(p)}${invite(p)}<p class="note">Make another member owner before leaving.</p>`,
  frame: (p, st) => ({ Free: members(p, { n: 1, cap: 1 }) + invite(p, { free: true }), Disabled: members(p, { cap: 6 }) + invite(p, { full: true, v: 'new@example.com' }), 'Only member': members(p, { n: 1 }) + `<p class="card notice">Delete account to remove this household.</p>`, Leave: form(`<h3>Leave household</h3>${field(p, 'lv', 'Type the household name to leave', { value: '', hint: "Type exactly Maya's household to continue." })}${btn('Leave', { primary: true, type: 'submit', aria: 'aria-disabled="true"', desc: `${p}-lv-h` })}`), 'Make owner dialog': `<div class="card big dialog" role="dialog" aria-modal="true" aria-labelledby="${p}-dt" aria-describedby="${p}-dd"><h3 id="${p}-dt">Make Sam owner of Maya's household?</h3><p id="${p}-dd">Sam can manage members and the plan. You become a member.</p><div class="actions">${btn('Keep', { primary: true, focus: true })}${btn('Make Sam owner')}</div></div>`, Dialog: `<div class="card big dialog" role="dialog" aria-modal="true" aria-labelledby="${p}-dt" aria-describedby="${p}-dd"><h3 id="${p}-dt">Remove Sam from Maya's household?</h3><p id="${p}-dd">They lose access straight away. Items they added stay in the list.</p><div class="actions">${btn('Keep', { primary: true, focus: true })}${btn('Remove Sam')}</div></div>`, Loading: `<div class="card pad" aria-busy="true"><p role="status">Loading members...</p></div>`, Error: invite(p, { v: 'maya@example', error: 'Enter an email address like name@example.com.' }), Focus: members(p, { n: 2 }).replace('<button type="button" class="btn"', '<button type="button" class="btn is-focus"') })[st] });

const joinCard = (p, h, body, acts) => card(`<h2>${h}</h2><p>${body}</p>${acts || ''}`, true);
add({ file: 'join', title: 'Join a household', nav: 'out', states: ['Error', 'Disabled', 'Other household', 'Loading', 'Focus'],
  main: (p) => `${hero('Join a household', '')}${joinCard(p, 'You have an invite', 'Maya invited you to Maya\'s household on Pantry Timer.', `<div class="actions">${btn('Sign up to join', { primary: true, href: '#signup' })}${btn('Sign in to join', { href: '#signin' })}</div>`)}`,
  frame: (p, st) => ({ Error: joinCard(p, 'Invite not valid', 'This invite is no longer valid. Ask Maya for a new one.'), Disabled: joinCard(p, 'Household is full', "Maya's household already has 6 members, the most the Household plan allows."), 'Other household': form(`<h2>Leave your household to join?</h2><p>You are already in Sam's flat. Joining Maya's household means leaving Sam's flat. Your items stay in Sam's flat.</p>${field(p, 'c', 'Type the new household name to confirm', { value: '' , hint: "Type exactly Maya's household to continue." })}${btn('Join Maya\'s household', { primary: true, type: 'submit', aria: 'aria-disabled="true"', desc: `${p}-c-h` })}`), Loading: joinCard(p, 'Joining', 'Joining Maya\'s household...', ''), Focus: joinCard(p, 'You have an invite', 'Maya invited you to Maya\'s household on Pantry Timer.', `<div class="actions">${btn('Sign up to join', { primary: true, href: '#signup', focus: true })}${btn('Sign in to join', { href: '#signin' })}</div>`) })[st] });

add({ file: 'no-household', title: 'No household', nav: 'in', states: ['Loading', 'Focus'],
  main: (p) => `${hero('No household', '')}${card("<p>You are no longer a member of Maya's household.</p>" + btn('Start a new household', { primary: true }), true)}`,
  frame: (p, st) => st === 'Loading' ? `<div class="card pad" aria-busy="true"><p role="status">Starting your household...</p></div>` : card("<p>You are no longer a member of Maya's household.</p>" + btn('Start a new household', { primary: true, focus: true }), true) });

const planBox = (p, o) => card(`<h2>Current plan: ${o.h}</h2><p>${o.line}</p>${o.extra || ''}<div class="actions">${o.acts}</div>`, true);
const compare = (p) => `<div class="grid">${planCard(p, 'Free', '$0', FREE)}${planCard(p, 'Household', '$3 a month', HH)}</div>`;
add({ file: 'settings-plan', title: 'Plan', nav: 'in', states: ['Active', 'Cancelled', 'After end', 'Dialog', 'Loading', 'Focus'],
  main: (p) => `${hero('Plan', '')}${SUB('plan')}${planBox(p, { h: 'Free', line: '5 of 30 items (Free plan).', acts: btn('Upgrade to Household, $3 a month', { primary: true, href: '#checkout' }) })}${compare(p)}`,
  frame: (p, st) => ({ Active: note('You are on Household.', false, 'status') + planBox(p, { h: 'Household', line: 'Renews on 1 Jan 2027. (test mode)', acts: btn('Cancel Household plan') }), Cancelled: planBox(p, { h: 'Household', line: 'Household until 1 Jan 2027, then Free.', acts: btn('Resume Household', { primary: true }) }), 'After end': planBox(p, { h: 'Free', line: 'You have 34 items; Free holds 30. You can view, edit and remove items, but not add new ones until you are under 30.', acts: btn('Upgrade to Household, $3 a month', { primary: true, href: '#checkout' }) }), Dialog: `<div class="card big dialog" role="dialog" aria-modal="true" aria-labelledby="${p}-dt" aria-describedby="${p}-dd"><h3 id="${p}-dt">Cancel your Household plan?</h3><p id="${p}-dd">Your plan stays active until 1 Jan 2027. After that you move to Free: 1 member, 30 items, no reminders. No items are deleted.</p><div class="actions">${btn('Keep Household', { primary: true, focus: true })}${btn('Cancel plan')}</div></div>`, Loading: `<div class="card pad" aria-busy="true"><p role="status">Loading your plan...</p></div>`, Focus: planBox(p, { h: 'Free', line: '5 of 30 items (Free plan).', acts: btn('Upgrade to Household, $3 a month', { primary: true, href: '#checkout', focus: true }) }) })[st] });

const checkout = (p, o = {}) => `<div role="region" aria-label="Test mode" class="card notice strong"><strong>TEST MODE.</strong> No card is taken and nothing is charged.</div>${o.err ? note('Test checkout could not finish. Nothing was charged. Try again.', true, 'alert') : ''}${card(`<h2>Your order</h2><p>Household plan, $3.00 / month (placeholder price)</p><p id="${p}-rp">This is a test. Confirming switches your household to the Household plan without a payment.</p><div class="actions">${btn(o.busy ? 'Confirming...' : 'Confirm test upgrade', { primary: true, disabled: o.busy, spin: o.busy, desc: p + '-rp', focus: o.focus })}${btn('Back', { href: '#plan' })}</div>`, true)}`;
add({ file: 'checkout', title: 'Checkout (test mode)', nav: 'in', states: ['Loading', 'Error', 'Focus'],
  main: (p) => `${hero('Checkout', '')}${checkout(p)}`,
  frame: (p, st) => ({ Loading: checkout(p, { busy: true }), Error: checkout(p, { err: true }), Focus: checkout(p, { focus: true }) })[st] });

const remPage = (p, o) => card(`${o.top || ''}${sw(p, o.on, 'Email me a daily list of what to eat first', o)}<p class="hint" id="${p}-hint">${o.line ?? 'Sent at 08:00 your time (Europe/Berlin).'}</p>${o.msg ? `<p role="status"><strong>${o.msg}</strong></p>` : ''}`, true);
add({ file: 'settings-reminders', title: 'Reminders', nav: 'in', states: ['Off', 'Free', 'Saved', 'Error', 'Loading', 'Turned off by email link', 'Focus'],
  main: (p) => `${hero('Reminders', '')}${SUB('reminders')}${remPage(p, { on: true })}`,
  frame: (p, st) => ({ Off: remPage(p, { on: false }), Free: remPage(p, { on: false, disabled: true, line: 'Email reminders need the Household plan.' }), Saved: remPage(p, { on: true, msg: 'Saved.' }), Error: remPage(p, { on: true, top: '<p class="err" role="alert">' + ICON + '<span>Reminders were not saved. Check your connection and press Try again.</span></p>' + btn('Try again') }), Loading: `<div class="card pad" aria-busy="true"><p role="status">Loading your reminders...</p></div>`, 'Turned off by email link': card('<p role="status">Reminders are off for maya@example.com. You can turn them back on in Settings.</p>', true), Focus: remPage(p, { on: true, focus: true }) })[st] });

const account = (p, o = {}) => `<section class="card big pad stack" aria-labelledby="${p}-a1"><h2 id="${p}-a1">Your details</h2>${field(p, 'dn', 'Display name', { value: 'Maya', max: 60, ac: 'name' })}${field(p, 'win', "Mark items 'Eat first' when this many days are left or fewer", { type: 'number', value: o.free ? '3' : (o.badwin ? '9' : '5'), ro: o.free, hint: o.free ? 'Changing this needs the Household plan.' : '', error: o.badwin ? 'Choose a number from 1 to 7.' : '', focus: o.focus })}<div class="actions">${btn('Save', { primary: true, type: 'submit' })}</div>${o.saved ? '<p role="status"><strong>Saved. Items with 5 days or fewer now show Eat first.</strong></p>' : ''}</section>
<section class="card big pad stack" aria-labelledby="${p}-a2"><h2 id="${p}-a2">Export your household list</h2><div class="actions">${btn('Download CSV')}${btn('Download JSON')}</div><h3>Import list from this browser</h3><div class="actions">${btn('Import list from this browser')}</div></section>
<section class="card big pad stack" aria-labelledby="${p}-a3"><h2 id="${p}-a3">Change password</h2>${field(p, 'cp', 'Current password', { type: 'password', value: 'correct horse', show: true, ac: 'current-password', error: o.badpw ? 'Current password is not right.' : '' })}${field(p, 'np', 'New password', { type: 'password', value: '', show: true, ac: 'new-password', hint: 'At least 8 characters.' })}${field(p, 'np2', 'Confirm new password', { type: 'password', value: '', show: true, ac: 'new-password' })}<div class="actions">${btn('Change password', { primary: true, type: 'submit' })}</div></section>
<section class="card big pad stack danger" aria-labelledby="${p}-a4"><h2 id="${p}-a4">${ICON.replace('<svg ', '<svg width="24" height="24" ')} Delete account</h2><p>This deletes your account and sign-in. If you are the only member, the household and all its items are deleted too. Otherwise the longest-standing member becomes owner. This cannot be undone. Download an export first if you want a copy.</p>${field(p, 'te', 'Type your email to confirm', { value: o.mis ? 'maya@exampl.com' : '', ac: 'off', hint: 'Type exactly maya@example.com to continue.', error: o.mis ? 'The email you typed does not match maya@example.com.' : '' })}${field(p, 'dp', 'Current password', { type: 'password', value: '', show: true, ac: 'current-password' })}<div class="actions">${btn('Delete my account', { aria: 'aria-disabled="true"', desc: `${p}-te-h` })}</div></section>`;
add({ file: 'settings-account', title: 'Account settings', nav: 'in', states: ['Error', 'Saved', 'Free', 'Mismatch', 'Loading', 'Focus'],
  main: (p) => `${hero('Account settings', '')}${SUB('account')}${account(p)}`,
  frame: (p, st) => ({ Error: account(p, { badwin: true, badpw: true }), Saved: account(p, { saved: true }), Free: account(p, { free: true }), Mismatch: account(p, { mis: true }), Loading: `<div class="card pad" aria-busy="true"><p role="status">Loading your settings...</p></div>`, Focus: account(p, { focus: true }) })[st] });

const mail = (to, subj, time, body, link) => `<li class="card pad stack"><p><strong>To:</strong> ${to}</p><h2>${subj}</h2><p class="meta" style="color:var(--color-text-muted)">${time}</p><p>${body}</p>${link ? `<p><a href="#x">${link}</a></p>` : ''}</li>`;
add({ file: 'dev-outbox', title: 'Outbox (dev only)', nav: 'in', states: ['Empty', 'Job ran', 'Focus'],
  main: (p) => `${hero('Outbox', '')}${note('Dev only. These emails were not sent. Passwords are never shown here.', true)}<div class="actions">${btn('Run reminder job now', { primary: true })}${btn('Advance clock to plan end')}${btn('Clear outbox')}</div><ul class="items">${mail('maya@example.com', 'Eat first today: 2 items', '1 Dec 2026, 08:00', 'Spinach, expires today<br>Greek yoghurt, 2 days left', 'Turn off these reminders')}${mail('maya@example.com', 'Reset your Pantry Timer password', '1 Dec 2026, 07:40', 'Use the link below within 60 minutes.', 'Set a new password')}</ul>`,
  frame: (p, st) => ({ Empty: card('<p>No emails yet.</p>', true), 'Job ran': note('Reminder job ran: 0 emails written.', false, 'status'), Focus: `<div class="actions">${btn('Run reminder job now', { primary: true, focus: true })}${btn('Advance clock to plan end')}${btn('Clear outbox')}</div>` })[st] });

const legal = (title, secs) => `${hero(title, '')}${note('Draft, not approved. This text is a placeholder and is not a legal agreement.', true)}${secs.map(([h, t]) => `<section class="card pad stack"><h2>${h}</h2><p>${t}</p></section>`).join('')}`;
add({ file: 'terms', title: 'Terms (draft)', nav: 'out', states: ['Focus'],
  main: (p) => legal('Terms (draft)', [['Using Pantry Timer', 'This test build lets a household keep one shared list of what expires next. Use it only for that.'], ['Your list', 'Items you add belong to your household. You can export or delete them at any time.'], ['Plans and billing', 'Billing runs in test mode. No card is taken and nothing is charged.'], ['Ending your account', 'You can delete your account in Settings. This cannot be undone.']]),
  frame: (p) => `<p>Footer and in-page links show the same focus ring:</p><p><a class="is-focus" href="#privacy">Privacy (draft)</a></p>` });
add({ file: 'privacy', title: 'Privacy (draft)', nav: 'out', states: ['Focus'],
  main: (p) => legal('Privacy (draft)', [['What we keep', 'Your email, your display name, your sign-in and the items on your household list.'], ['Who can see it', 'Only members of your household can see your list.'], ['Emails', 'We send reminders you turn on and password reset links. In this test build they go to the Outbox.'], ['Deleting your data', 'Deleting your account removes your rows from the database.']]),
  frame: (p) => `<p>Footer and in-page links show the same focus ring:</p><p><a class="is-focus" href="#terms">Terms (draft)</a></p>` });

add({ file: 'shared-states', title: 'Not found', nav: 'in', states: ['Account menu', 'Loading', 'Server down', 'Save failed', 'Retry exhausted', 'Session expired', 'Server error', 'Long content', 'Focus'],
  main: (p) => `${hero('Not found', 'This item does not exist or is not in your household.')}<p style="text-align:center">${btn('Back to your list', { primary: true, href: '#app' })}</p>`,
  frame: (p, st) => ({ 'Account menu': `<div class="card big pad stack"><button type="button" class="btn is-focus" aria-haspopup="true" aria-expanded="true" aria-controls="${p}-am">Account: Maya</button><ul id="${p}-am" class="items"><li><a class="btn" href="#settings">Settings</a></li><li><button type="button" class="btn">Sign out</button></li></ul></div>`, Loading: skel(p), 'Server down': `<div class="card banner" role="alert"><span><strong>Can't reach the Pantry Timer server.</strong> Your last changes may not be saved. We'll keep trying.</span>${btn('Try again')}</div>`, 'Save failed': `<p class="err" role="alert">${ICON}<span>Spinach was not saved. Check your connection and press Try again.</span></p>${btn('Try again')}`, 'Retry exhausted': `<div class="card banner" role="alert"><span>Still can't reach the server. Press Try again.</span>${btn('Try again')}</div>`, 'Session expired': note('Your session ended. Sign in again to continue.', false, 'status'), 'Server error': `<p class="err" role="alert">${ICON}<span>Something went wrong on the server. Nothing was changed. Try again.</span></p>`, 'Long content': `<ul class="items"><li class="card row"><div><p class="name item-long">&lt;script&gt;alert(1)&lt;/script&gt; Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa</p><p class="meta">2 days left, 3 Dec 2026. Added by a former member</p></div><div class="right">${badge('Eat first')}${btn('Remove', { label: 'Remove long item' })}</div></li></ul>`, Focus: `<p style="text-align:center">${btn('Back to your list', { primary: true, href: '#app', focus: true })}</p>` })[st] });

function shell(pg) {
  const p = pg.file.replace(/[^a-z]/g, '');
  const nav = pg.nav === 'in' ? `<a class="btn" href="#app">Household list</a><a class="btn" href="#settings">Settings</a><button type="button" class="btn" aria-haspopup="true" aria-expanded="false">Account: Maya</button>` : `<a class="btn" href="#signin">Sign in</a><a class="btn primary" href="#signup">Sign up</a>`;
  const strip = (h) => h.replace(/<section class="([^"]*)" aria-labelledby="[^"]*"/g, '<section class="$1"').replace(/ role="region" aria-label="Test mode"/g, '').replace(/ role="status"/g, '').replace(/ aria-busy="true"(?=[^>]*>\s*<p>Loading)/g, '');
  const frames = pg.states.map((st, i) => `<section class="frame" aria-label="State: ${st}"><h3 class="tag">State: ${st}</h3>${strip(pg.frame(`${p}${i}`, st))}</section>`).join('\n');
  return `<!doctype html>
<html lang="en" data-look="a">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pg.title} · Pantry Timer</title>
<style>
${css('a')}${EXTRA}</style>
</head>
<body data-states="${pg.states.join('|')}">
<a class="skip" href="#main">Skip to main content</a>
<div class="devbar" role="region" aria-label="Dev build">Dev build: emails go to the <a href="#outbox">Outbox</a></div>
<header class="hdr"><span class="wordmark"><span class="mark" aria-hidden="true"></span>Pantry Timer</span><nav aria-label="Main" class="actions">${nav}</nav></header>
<main id="main" tabindex="-1">
<div class="stack-lg">${pg.main(p + 'm')}</div>
${(/role="status"/.test(pg.main(p + 'm'))) ? '' : '<p role="status" class="sr-only"></p>'}
<div class="states"><h2>All states</h2>
${frames}
</div>
</main>
<footer class="foot"><a href="#terms">Terms (draft)</a><a href="#privacy">Privacy (draft)</a><span>Pantry Timer, test build</span><span class="tag-test">TEST BUILD</span></footer>
</body>
</html>
`;
}
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.html')) fs.unlinkSync(path.join(OUT, f));
const written = [];
for (const pg of PAGES) { const f = `look-a-${pg.file}.html`; fs.writeFileSync(path.join(OUT, f), shell(pg)); written.push(f); }
console.log(written.join('\n'));
