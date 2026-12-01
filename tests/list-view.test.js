// List rendering, edit rows, drafts and the keepalive request (design.md Rules 71, 73 to 75, 78, 103; ux.md J6, J7, J4.6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, el } from './fake-dom.js';
import { renderList, buildEditRow, findButton, rowPhrase, insertItem } from '../src/client/list-view.js';
import { saveDrafts, takeDrafts, DRAFTS_KEY, sessionEndedPath } from '../src/client/drafts.js';
import { createApi } from '../src/client/api.js';

const TODAY = '2026-06-15';

function listDoc() {
  const doc = createDocument();
  const empty = el(doc, doc.body, 'p', { id: 'empty' });
  const list = el(doc, doc.body, 'ul', { id: 'list', hidden: true });
  return { doc, list, empty };
}

const items = [
  { id: 2, name: 'Milk', expiry: '2026-06-18', addedBy: 'Ana' },
  { id: 1, name: 'Ham', expiry: '2026-06-13', addedBy: null },
  { id: 3, name: '<b>x</b>', expiry: '2026-06-20', addedBy: 'Sam' },
];

const texts = (node) => node.children.map((c) => c.textContent);
const byClass = (node, cls) => [...node.walk()].filter((n) => n.className.split(' ').includes(cls));

test('renderList shows rows soonest first and returns the display order; the empty message hides (Rules 6, 75)', () => {
  const { list, empty } = listDoc();
  const ids = renderList(list, items, { today: TODAY, windowDays: 3, locale: 'en-US' });
  assert.deepEqual(ids, [1, 2, 3]);
  assert.equal(list.hidden, false);
  assert.equal(empty.hidden, true);
  assert.equal(list.children.length, 3);
});

test('a row reads: tape phrase, name, badges as separate elements, meta with date and Added by, then Edit and Remove (Rule 75)', () => {
  const { list } = listDoc();
  renderList(list, items, { today: TODAY, windowDays: 3, locale: 'en-US' });
  const ham = list.children[0];
  const tags = ham.children.filter((c) => c.tagName !== '#TEXT');
  assert.deepEqual(tags.map((c) => `${c.tagName}.${c.className}`), ['P.tape', 'SPAN.name', 'SPAN.badge b-exp', 'SPAN.badge b-eat', 'P.meta', 'DIV.actions']);
  assert.equal(tags[0].textContent, 'expired 2 days ago');
  assert.equal(tags[1].textContent, 'Ham');
  assert.equal(tags[2].textContent, 'Expired');
  assert.equal(tags[3].textContent, 'Eat first');
  assert.deepEqual(texts(tags[4]), ['Expiry date: 6/13/2026', 'Added by a former member']);
  const [edit, remove] = tags[5].children;
  assert.equal(edit.textContent, 'Edit');
  assert.equal(edit.getAttribute('aria-label'), 'Edit Ham');
  assert.equal(edit.getAttribute('data-id'), '1');
  assert.equal(edit.getAttribute('type'), 'button');
  assert.equal(remove.textContent, 'Remove');
  assert.equal(remove.getAttribute('aria-label'), 'Remove Ham');
  assert.equal(remove.getAttribute('data-id'), '1');
  assert.ok(ham.className.split(' ').includes('item'));
});

test('Eat first follows the viewer window, Expired only for past dates, and markup stays text (Rules 5 changed, 71; base Rule 20)', () => {
  const { list } = listDoc();
  renderList(list, items, { today: TODAY, windowDays: 3, locale: 'en-US' });
  const milk = list.children[1];
  assert.deepEqual(byClass(milk, 'badge').map((b) => b.textContent), ['Eat first']);
  assert.equal(byClass(list.children[2], 'badge').length, 0);
  assert.equal(byClass(list.children[2], 'name')[0].textContent, '<b>x</b>');
  renderList(list, items, { today: TODAY, windowDays: 5, locale: 'en-US' });
  assert.deepEqual(byClass(list.children[2], 'badge').map((b) => b.textContent), ['Eat first']);
  renderList(list, items, { today: TODAY, windowDays: 1, locale: 'en-US' });
  assert.equal(byClass(list.children[1], 'badge').length, 0);
});

test('read-only rows have no Edit or Remove (Rule 68)', () => {
  const { list } = listDoc();
  renderList(list, items, { today: TODAY, windowDays: 3, locale: 'en-US', readOnly: true });
  assert.equal(byClass(list, 'actions').length, 0);
});

test('an empty list hides the ul and shows the empty message', () => {
  const { list, empty } = listDoc();
  assert.deepEqual(renderList(list, [], { today: TODAY, windowDays: 3 }), []);
  assert.equal(list.hidden, true);
  assert.equal(empty.hidden, false);
});

test('findButton finds Edit or Remove by item id, else null', () => {
  const { list } = listDoc();
  renderList(list, items, { today: TODAY, windowDays: 3, locale: 'en-US' });
  assert.equal(findButton(list, 'remove', 2).getAttribute('aria-label'), 'Remove Milk');
  assert.equal(findButton(list, 'edit', 3).getAttribute('aria-label'), 'Edit <b>x</b>');
  assert.equal(findButton(list, 'remove', 99), null);
});

test('buildEditRow is a form labelled "Edit <name>" with Name, Expiry date, their error slots, Save and Cancel (Rule 74)', () => {
  const { doc } = listDoc();
  const r = buildEditRow(doc, items[0], { name: 'Oat milk', date: '2026-06-19' });
  assert.equal(r.form.tagName, 'FORM');
  // Named by a visually hidden title inside the row, so the row still carries the item name as text.
  assert.equal(r.form.getAttribute('aria-labelledby'), 'edit-title');
  assert.equal(r.form.getAttribute('aria-label'), null);
  assert.equal(r.title.id, 'edit-title');
  assert.equal(r.title.className, 'sr');
  assert.equal(r.title.textContent, 'Edit Milk');
  assert.equal(r.form.children[0], r.title);
  assert.equal(r.name.value, 'Oat milk');
  assert.equal(r.date.value, '2026-06-19');
  assert.equal(r.name.id, 'edit-name');
  assert.equal(r.date.id, 'edit-date');
  assert.equal(r.date.getAttribute('type'), 'date');
  assert.equal(r.name.getAttribute('maxlength'), '100');
  const labels = [...r.li.walk()].filter((n) => n.tagName === 'LABEL');
  assert.deepEqual(labels.map((l) => [l.textContent, l.getAttribute('for')]), [['Name', 'edit-name'], ['Expiry date', 'edit-date']]);
  assert.ok([...r.li.walk()].some((n) => n.id === 'edit-name-error' && n.hidden));
  assert.ok([...r.li.walk()].some((n) => n.id === 'edit-date-error' && n.hidden));
  assert.equal(r.save.textContent, 'Save');
  assert.equal(r.save.getAttribute('type'), 'submit');
  assert.equal(r.cancel.textContent, 'Cancel');
  assert.equal(r.cancel.getAttribute('type'), 'button');
  assert.equal(r.error.getAttribute('role'), 'alert');
  const plain = buildEditRow(doc, items[0]);
  assert.equal(plain.name.value, 'Milk');
  assert.equal(plain.date.value, '2026-06-18');
});

test('renderList keeps the open edit row element in its sorted place (values and focus survive a re-render)', () => {
  const { doc, list } = listDoc();
  const edit = buildEditRow(doc, items[0]);
  edit.name.value = 'typed';
  renderList(list, items, { today: TODAY, windowDays: 3, locale: 'en-US', editing: { id: 2, li: edit.li } });
  assert.equal(list.children[1], edit.li);
  assert.equal(edit.name.value, 'typed');
});

test('rowPhrase and insertItem', () => {
  assert.equal(rowPhrase('2026-06-18', TODAY, 3), '3 days left');
  const next = insertItem(items, { id: 9, name: 'N', expiry: '2026-06-15', addedBy: 'Ana' });
  assert.equal(next.length, 4);
  assert.equal(items.length, 3, 'returns a new array');
  const replaced = insertItem(next, { id: 9, name: 'N2', expiry: '2026-06-16', addedBy: 'Ana' });
  assert.equal(replaced.length, 4);
  assert.equal(replaced.find((i) => i.id === 9).name, 'N2');
});

// ---------- drafts.js ----------

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('drafts are saved under pt.drafts and taken back once (Rule 78)', () => {
  const s = memoryStorage();
  saveDrafts(s, { add: { name: 'Eggs', date: '2026-06-18' }, edit: { id: 2, name: 'Oat milk', date: '2026-06-18' } });
  assert.equal(DRAFTS_KEY, 'pt.drafts');
  assert.deepEqual(JSON.parse(s.getItem('pt.drafts')), { add: { name: 'Eggs', date: '2026-06-18' }, edit: { id: 2, name: 'Oat milk', date: '2026-06-18' } });
  assert.deepEqual(takeDrafts(s), { add: { name: 'Eggs', date: '2026-06-18' }, edit: { id: 2, name: 'Oat milk', date: '2026-06-18' } });
  assert.equal(s.getItem('pt.drafts'), null);
  assert.equal(takeDrafts(s), null);
});

test('takeDrafts drops malformed or hostile drafts and keeps only strings and an integer id', () => {
  const s = memoryStorage();
  s.setItem('pt.drafts', '{not json');
  assert.equal(takeDrafts(s), null);
  assert.equal(s.getItem('pt.drafts'), null);
  s.setItem('pt.drafts', JSON.stringify({ add: { name: 5, date: ['x'] }, edit: { id: 'x', name: 'n', date: 'd' }, extra: 1 }));
  assert.deepEqual(takeDrafts(s), { add: { name: '', date: '' }, edit: null });
  s.setItem('pt.drafts', JSON.stringify([1]));
  assert.equal(takeDrafts(s), null);
});

test('drafts tolerate blocked storage', () => {
  const blocked = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.doesNotThrow(() => saveDrafts(blocked, { add: { name: 'a', date: '' }, edit: null }));
  assert.equal(takeDrafts(blocked), null);
  assert.equal(takeDrafts(null), null);
});

test('sessionEndedPath sends the person to sign-in with next and the session-ended notice (Rule 78)', () => {
  assert.equal(sessionEndedPath('/app'), '/signin?next=%2Fapp&notice=session-ended');
});

// ---------- api.js keepalive (Rule 103) ----------

test('api.request passes keepalive through for the pagehide DELETE with the CSRF header (Rule 103)', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return { status: calls.length === 1 ? 200 : 204, ok: true, headers: new Map(), text: async () => (calls.length === 1 ? '{"csrfToken":"t"}' : '') };
  };
  const api = createApi({ fetchImpl });
  await api.loadMe();
  await api.request('DELETE', '/api/items/4', undefined, {}, { keepalive: true });
  assert.equal(calls[1].init.keepalive, true);
  assert.equal(calls[1].init.headers['X-CSRF-Token'], 't');
  assert.equal(calls[0].init.keepalive, undefined);
});
