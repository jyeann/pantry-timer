// List rendering for /app (design.md Rules 71, 74, 75; base view.js ported to Look 1). DOM only; text reaches the
// DOM through textContent, value and setAttribute (base Rule 20).
import { daysBetween, formatDate } from '../dates.js';
import { sortItems } from '../items.js';
import { statusForWindow } from '../shared/eat-first.js';
import { ITEMS } from '../shared/copy.js';

/** @typedef {{id: number, name: string, expiry: string, addedBy: string | null}} ServerItem */

function make(doc, tag, className, text) {
  const e = doc.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(doc, className, text, label, id) {
  const b = make(doc, 'button', className, text);
  b.setAttribute('type', 'button');
  b.setAttribute('aria-label', label);
  b.setAttribute('data-id', String(id));
  return b;
}

/** Rule 71: the phrase for this viewer's today and window. */
export function rowPhrase(expiry, today, windowDays) {
  return statusForWindow(daysBetween(today, expiry), windowDays).phrase;
}

/**
 * Rule 75 row, in reading order: tape phrase, name, badges, meta (date, Added by), actions.
 * @param {Document} doc
 * @param {ServerItem} item
 * @param {{today: string, windowDays: number, locale?: string, readOnly?: boolean}} opts
 */
export function buildRow(doc, item, { today, windowDays, locale, readOnly = false }) {
  const status = statusForWindow(daysBetween(today, item.expiry), windowDays);
  const li = make(doc, 'li', 'item');
  li.setAttribute('data-id', String(item.id));
  li.append(make(doc, 'p', 'tape', status.phrase), make(doc, 'span', 'name', item.name));
  // A text space before each badge keeps the reading order "Milk Expired Eat first" (base view.js).
  if (status.expired) li.append(doc.createTextNode(' '), make(doc, 'span', 'badge b-exp', ITEMS.expired));
  if (status.eatFirst) li.append(doc.createTextNode(' '), make(doc, 'span', 'badge b-eat', ITEMS.eatFirst));
  const meta = make(doc, 'p', 'meta');
  meta.append(make(doc, 'span', '', ITEMS.expiryDate(formatDate(item.expiry, locale))), make(doc, 'span', '', ITEMS.addedBy(item.addedBy)));
  li.append(meta);
  if (!readOnly) {
    const actions = make(doc, 'div', 'actions');
    actions.append(
      button(doc, 'btn-quiet edit', ITEMS.edit, ITEMS.editLabel(item.name), item.id),
      button(doc, 'btn-quiet remove', ITEMS.remove, ITEMS.removeLabel(item.name), item.id),
    );
    li.append(actions);
  }
  return li;
}

function field(doc, id, labelText, input) {
  const wrap = make(doc, 'div', 'field');
  const label = make(doc, 'label', '', labelText);
  label.setAttribute('for', id);
  input.id = id;
  const err = make(doc, 'p', 'field-error');
  err.id = `${id}-error`;
  err.hidden = true;
  wrap.append(label, input, err);
  return wrap;
}

/**
 * Rule 74: the inline edit form that replaces a row.
 * @param {Document} doc
 * @param {ServerItem} item
 * @param {{name?: string, date?: string}} [values] restored draft values (Rule 78)
 */
export function buildEditRow(doc, item, values = {}) {
  const li = make(doc, 'li', 'item editing');
  li.setAttribute('data-id', String(item.id));
  const form = make(doc, 'form', 'edit');
  // Visually hidden title as the form's name: the open row still contains the item name as text (ux.md J7.1).
  const title = make(doc, 'p', 'sr', ITEMS.editLabel(item.name));
  title.setAttribute('id', 'edit-title');
  form.setAttribute('aria-labelledby', 'edit-title');
  form.setAttribute('novalidate', '');
  const name = make(doc, 'input');
  name.setAttribute('maxlength', '100');
  name.setAttribute('autocomplete', 'off');
  name.value = values.name ?? item.name;
  const date = make(doc, 'input');
  date.setAttribute('type', 'date');
  date.value = values.date ?? item.expiry;
  const error = make(doc, 'p', 'err');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const save = make(doc, 'button', 'btn', ITEMS.save);
  save.setAttribute('type', 'submit');
  const cancel = make(doc, 'button', 'btn-quiet', ITEMS.cancel);
  cancel.setAttribute('type', 'button');
  const actions = make(doc, 'div', 'actions');
  actions.append(save, cancel);
  form.append(title, field(doc, 'edit-name', ITEMS.name, name), field(doc, 'edit-date', ITEMS.expiryLabel, date), error, actions);
  li.append(form);
  return { li, form, title, name, date, save, cancel, error };
}

/**
 * Rebuild the list in display order; an open edit row element is kept as is. Toggles the empty message.
 * @param {HTMLElement} list
 * @param {ServerItem[]} items
 * @param {{today: string, windowDays: number, locale?: string, readOnly?: boolean, editing?: {id: number, li: HTMLElement} | null}} opts
 * @returns {number[]} ids in display order
 */
export function renderList(list, items, opts) {
  const doc = list.ownerDocument;
  const sorted = sortItems(items);
  const rows = sorted.map((item) => (opts.editing && opts.editing.id === item.id ? opts.editing.li : buildRow(doc, item, opts)));
  list.replaceChildren(...rows);
  list.hidden = rows.length === 0;
  const empty = doc.getElementById('empty');
  if (empty) empty.hidden = rows.length > 0;
  return sorted.map((i) => i.id);
}

function* descendants(node) {
  for (const c of node.children) {
    yield c;
    yield* descendants(c);
  }
}

/** The Edit or Remove button of an item, or null. */
export function findButton(list, kind, id) {
  for (const n of descendants(list)) {
    if (n.tagName === 'BUTTON' && n.getAttribute('data-id') === String(id) && n.className.split(' ').includes(kind)) return n;
  }
  return null;
}

/** A new array with `item` added, or replacing the item with the same id. */
export function insertItem(items, item) {
  return [...items.filter((i) => i.id !== item.id), item];
}
