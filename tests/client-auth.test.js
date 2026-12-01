// Browser modules for the auth pages (design.md Module layout src/client; Rules 38, 55, 56, 62, 80; ux.md J2 to J5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, el } from './fake-dom.js';
import { createApi } from '../src/client/api.js';
import { setFieldError, clearFieldErrors, renderSummary, showProblems, wireShowHide, problemItems } from '../src/client/forms.js';
import { createCountdown } from '../src/client/countdown.js';
import { readNotice, dropNoticeParam, mountAccountMenu, writeStatus, announcesNotice } from '../src/client/frame.js';
import { safeOutboxLink, renderOutbox } from '../src/client/outbox-view.js';

// ---------- api.js ----------

function fakeFetch(responses) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const r = responses.shift();
    if (r instanceof Error) throw r;
    return { status: r.status, ok: r.status >= 200 && r.status < 300, headers: new Map(), text: async () => (r.body === undefined ? '' : JSON.stringify(r.body)) };
  };
  fn.calls = calls;
  return fn;
}

test('api.loadMe stores the CSRF token and later writes send it with a JSON body (Rule 55)', async () => {
  const f = fakeFetch([{ status: 200, body: { csrfToken: 'tok', user: {} } }, { status: 204 }, { status: 201, body: { ok: 1 } }]);
  const api = createApi({ fetchImpl: f });
  const me = await api.loadMe();
  assert.equal(me.status, 200);
  assert.equal(api.csrfToken, 'tok');
  const del = await api.request('DELETE', '/api/session');
  assert.equal(del.status, 204);
  assert.equal(del.body, null);
  assert.equal(f.calls[1].init.headers['X-CSRF-Token'], 'tok');
  assert.equal(f.calls[1].init.body, undefined);
  const post = await api.request('POST', '/api/x', { a: 1 });
  assert.deepEqual(post.body, { ok: 1 });
  assert.equal(f.calls[2].init.headers['Content-Type'], 'application/json');
  assert.equal(f.calls[2].init.body, '{"a":1}');
  assert.equal(f.calls[2].init.credentials, 'same-origin');
  assert.equal(f.calls[0].init.headers['X-CSRF-Token'], undefined, 'GET carries no token');
});

test('api refuses paths that are not same-origin root-relative (Rule 22 changed)', async () => {
  const api = createApi({ fetchImpl: fakeFetch([]) });
  for (const p of ['https://evil.test/', '//evil.test/x', 'api/me', 5]) await assert.rejects(api.request('GET', p), TypeError);
});

test('api passes network failures through and tolerates a non-JSON body', async () => {
  const f = fakeFetch([new TypeError('Failed to fetch')]);
  await assert.rejects(createApi({ fetchImpl: f }).request('GET', '/api/me'), TypeError);
  const g = async () => ({ status: 500, ok: false, headers: new Map(), text: async () => '<html>' });
  const r = await createApi({ fetchImpl: g }).loadMe();
  assert.equal(r.status, 500);
  assert.equal(r.body, null);
});

// ---------- forms.js ----------

function signupForm() {
  const doc = createDocument();
  const summary = el(doc, doc.body, 'div', { id: 'summary', role: 'alert', hidden: true });
  const email = el(doc, doc.body, 'input', { id: 'email' });
  el(doc, doc.body, 'p', { id: 'email-error', hidden: true });
  const password = el(doc, doc.body, 'input', { id: 'password', type: 'password', 'aria-describedby': 'password-hint' });
  el(doc, doc.body, 'p', { id: 'password-hint', text: 'At least 8 characters.' });
  el(doc, doc.body, 'p', { id: 'password-error', hidden: true });
  const terms = el(doc, doc.body, 'input', { id: 'terms', type: 'checkbox' });
  el(doc, doc.body, 'p', { id: 'terms-error', hidden: true });
  return { doc, summary, email, password, terms };
}

test('setFieldError shows the text under the field, marks it invalid and adds it to aria-describedby after the hint (ux.md J3.2)', () => {
  const { doc, password } = signupForm();
  setFieldError(doc, 'password', 'Password must be at least 8 characters. Yours has 5.');
  const err = doc.getElementById('password-error');
  assert.equal(err.hidden, false);
  assert.equal(err.textContent, 'Password must be at least 8 characters. Yours has 5.');
  assert.equal(password.getAttribute('aria-invalid'), 'true');
  assert.equal(password.getAttribute('aria-describedby'), 'password-hint password-error');
  setFieldError(doc, 'password', 'again');
  assert.equal(password.getAttribute('aria-describedby'), 'password-hint password-error', 'not added twice');
  clearFieldErrors(doc, ['password', 'email', 'missing']);
  assert.equal(err.hidden, true);
  assert.equal(err.textContent, '');
  assert.equal(password.getAttribute('aria-invalid'), null);
  assert.equal(password.getAttribute('aria-describedby'), 'password-hint');
  const email = doc.getElementById('email');
  setFieldError(doc, 'email', 'x');
  clearFieldErrors(doc, ['email']);
  assert.equal(email.getAttribute('aria-describedby'), null, 'empty describedby removed');
});

test('renderSummary shows "There are N problems" with one link per field only for 2 or more errors (Rule 80)', () => {
  const { doc, summary, password } = signupForm();
  renderSummary(doc, summary, [{ inputId: 'email', message: 'a' }]);
  assert.equal(summary.hidden, true);
  assert.equal(summary.children.length, 0);
  renderSummary(doc, summary, [{ inputId: 'email', message: 'a' }, { inputId: 'password', message: 'b' }, { inputId: 'terms', message: 'c' }]);
  assert.equal(summary.hidden, false);
  const [h2, list] = summary.children;
  assert.equal(h2.tagName, 'H2');
  assert.equal(h2.textContent, 'There are 3 problems');
  const links = list.children.map((li) => li.children[0]);
  assert.deepEqual(links.map((a) => a.textContent), ['a', 'b', 'c']);
  assert.equal(links[1].getAttribute('href'), '#password');
  const e = links[1].click();
  assert.equal(e.defaultPrevented, true);
  assert.equal(doc.activeElement, password);
});

test('showProblems clears old errors, shows the new ones, clears the password and focuses the first invalid field (ux.md J3.6)', () => {
  const { doc, summary, email, password } = signupForm();
  email.value = 'x';
  password.value = 'short';
  setFieldError(doc, 'terms', 'old');
  showProblems(doc, { summary, fieldIds: ['email', 'password', 'terms'], clear: [password] }, [{ inputId: 'password', message: 'short!' }]);
  assert.equal(doc.getElementById('terms-error').hidden, true, 'old error cleared');
  assert.equal(doc.getElementById('password-error').textContent, 'short!');
  assert.equal(password.value, '');
  assert.equal(email.value, 'x', 'other values kept');
  assert.equal(doc.activeElement, password);
  assert.equal(summary.hidden, true);
  showProblems(doc, { summary, fieldIds: ['email', 'password', 'terms'], clear: [] }, []);
  assert.equal(doc.getElementById('password-error').hidden, true);
});

test('problemItems maps shared problems to input ids and copy.js messages', () => {
  const items = problemItems([{ field: 'email', code: 'invalid' }, { field: 'password', code: 'too_short', params: { length: 5 } }], { email: 'su-email', password: 'su-pw' });
  assert.deepEqual(items, [
    { inputId: 'su-email', message: 'Enter an email address like name@example.com.' },
    { inputId: 'su-pw', message: 'Password must be at least 8 characters. Yours has 5.' },
  ]);
  assert.deepEqual(problemItems([{ field: 'terms', code: 'required' }]), [{ inputId: 'terms', message: 'Tick the box to agree to the draft Terms and Privacy notice.' }]);
});

test('wireShowHide toggles the input type and aria-pressed; the label stays "Show password" (ux.md AC-J3.7)', () => {
  const doc = createDocument();
  const input = el(doc, doc.body, 'input', { id: 'pw', type: 'password' });
  const button = el(doc, doc.body, 'button', { 'aria-pressed': 'false', text: 'Show password' });
  wireShowHide(button, input);
  button.click();
  assert.equal(input.type, 'text');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.equal(button.textContent, 'Show password');
  button.click();
  assert.equal(input.type, 'password');
  assert.equal(button.getAttribute('aria-pressed'), 'false');
});

// ---------- countdown.js (Rule 56, ux.md J4.5) ----------

function fakeTimers() {
  let now = 0;
  const jobs = new Map();
  let id = 0;
  return {
    setInterval(fn, ms) { id += 1; jobs.set(id, { fn, ms, at: now + ms }); return id; },
    clearInterval(i) { jobs.delete(i); },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const next = [...jobs.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        now = next[1].at;
        next[1].at += next[1].ms;
        next[1].fn();
      }
      now = end;
    },
    get count() { return jobs.size; },
  };
}

test('the countdown ticks once a second and calls onDone exactly once at zero (Rule 56)', () => {
  const timers = fakeTimers();
  const ticks = [];
  let done = 0;
  const c = createCountdown({ timers, seconds: 3, onTick: (s) => ticks.push(s), onDone: () => { done += 1; } });
  c.start();
  assert.deepEqual(ticks, [3]);
  timers.advance(2000);
  assert.deepEqual(ticks, [3, 2, 1]);
  assert.equal(done, 0);
  timers.advance(1000);
  assert.equal(done, 1);
  assert.equal(timers.count, 0);
  timers.advance(5000);
  assert.equal(done, 1);
  const d = createCountdown({ timers, seconds: 5, onTick: () => {}, onDone: () => { done += 1; } });
  d.start();
  d.stop();
  timers.advance(10_000);
  assert.equal(done, 1, 'stopped countdown never finishes');
});

// ---------- frame.js ----------

test('readNotice maps a known notice key to its text and ignores unknown keys (Rule 62)', () => {
  assert.deepEqual(readNotice('?notice=signed-out'), { key: 'signed-out', text: 'You are signed out.' });
  assert.deepEqual(readNotice('?next=%2Fapp&notice=session-ended'), { key: 'session-ended', text: 'Your session ended. Sign in again to continue.' });
  assert.equal(readNotice('?notice=evil'), null);
  assert.equal(readNotice(''), null);
});

test('the joined notice stays in its visible banner only; other notices are also announced (ux.md J2.3, J10.4, J14.3)', () => {
  assert.equal(announcesNotice('joined'), false);
  for (const key of ['welcome', 'upgraded', 'signed-out']) assert.equal(announcesNotice(key), true, key);
});

test('dropNoticeParam removes only notice from the address bar with replaceState (Rule 62)', () => {
  const calls = [];
  const history = { replaceState: (...a) => calls.push(a) };
  dropNoticeParam({ pathname: '/signin', search: '?next=%2Fapp&notice=signed-out', hash: '' }, history);
  assert.deepEqual(calls, [[null, '', '/signin?next=%2Fapp']]);
  dropNoticeParam({ pathname: '/app', search: '?notice=welcome', hash: '' }, history);
  assert.deepEqual(calls[1], [null, '', '/app']);
  dropNoticeParam({ pathname: '/app', search: '', hash: '' }, history);
  assert.equal(calls.length, 2, 'nothing to remove');
});

test('the account menu is a button "Account: <name>" that opens a menu with "Sign out" (ux.md J4.1)', async () => {
  const doc = createDocument();
  const nav = el(doc, doc.body, 'div', { id: 'nav' });
  let signedOut = 0;
  const menu = mountAccountMenu({ doc, container: nav, label: 'Ana', onSignOut: async () => { signedOut += 1; } });
  const button = nav.children[0];
  assert.equal(button.tagName, 'BUTTON');
  assert.equal(button.textContent, 'Account: Ana');
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  const list = nav.children[1];
  assert.equal(list.hidden, true);
  assert.equal(button.getAttribute('aria-controls'), list.id);
  button.click();
  assert.equal(list.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  const signOut = list.children.at(-1).children[0];
  assert.equal(signOut.textContent, 'Sign out');
  assert.equal(doc.activeElement, list.children[0].children[0], 'focus moves to the first entry of the open menu');
  list.dispatch('keydown', { key: 'Escape' });
  assert.equal(list.hidden, true);
  assert.equal(doc.activeElement, button);
  button.click();
  list.dispatch('keydown', { key: 'Tab' });
  assert.equal(list.hidden, false, 'other keys keep it open');
  signOut.click();
  await Promise.resolve();
  assert.equal(signedOut, 1);
  menu.close();
  assert.equal(list.hidden, true);
});

test('writeStatus replaces the status region text (base Rule 21)', () => {
  const doc = createDocument();
  const region = el(doc, doc.body, 'div', { role: 'status', id: 'status' });
  writeStatus(region, 'one');
  writeStatus(region, 'two');
  assert.equal(region.textContent, 'two');
  writeStatus(null, 'ignored');
});

// ---------- outbox-view.js (Rule 96, Security notes) ----------

test('outbox links are rendered only for the allowed root-relative patterns', () => {
  assert.equal(safeOutboxLink(`/reset?token=${'a'.repeat(43)}`), true);
  assert.equal(safeOutboxLink('/join/ABCD-1234'), true);
  for (const bad of ['javascript:alert(1)', 'https://evil.test/reset', '//evil.test', '/reset?token=<x>', null]) assert.equal(safeOutboxLink(bad), false, String(bad));
});

test('renderOutbox shows To, Subject, time and the body as text, links only when allowed, and the empty text (ux.md Screens /dev/outbox)', () => {
  const doc = createDocument();
  const list = el(doc, doc.body, 'ul', { id: 'messages' });
  const empty = el(doc, doc.body, 'p', { id: 'empty', hidden: true });
  renderOutbox(doc, { list, empty }, []);
  assert.equal(empty.hidden, false);
  assert.equal(list.children.length, 0);
  renderOutbox(doc, { list, empty }, [{
    id: 'm1', createdAt: '2026-06-15T16:00:00.000Z', kind: 'password_reset', to: 'a@b.co', subject: '<b>Hi</b>', text: 'Body <script>',
    links: [{ text: 'Set a new password', href: `/reset?token=${'a'.repeat(43)}` }, { text: 'Bad', href: 'javascript:alert(1)' }], headers: {},
  }]);
  assert.equal(empty.hidden, true);
  const item = list.children[0];
  const text = item.textContent;
  assert.match(text, /To: a@b\.co/);
  assert.match(text, /Subject: <b>Hi<\/b>/);
  assert.match(text, /Body <script>/);
  const anchors = [...item.walk()].filter((n) => n.tagName === 'A');
  assert.deepEqual(anchors.map((a) => [a.textContent, a.getAttribute('href')]), [['Set a new password', `/reset?token=${'a'.repeat(43)}`]]);
  assert.ok(text.includes('Bad'), 'a refused link is shown as plain text');
  const time = [...item.walk()].find((n) => n.tagName === 'TIME');
  assert.equal(time.getAttribute('datetime'), '2026-06-15T16:00:00.000Z');
});
