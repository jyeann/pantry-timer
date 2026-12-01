// DOM only (design.md Rules 13, 20, 21, 24, 25). Strings reach the DOM through textContent, value or setAttribute only.
import { daysBetween, formatDate } from './dates.js';
import { statusFor } from './status.js';
import { sortItems } from './items.js';

/** @typedef {import('./items.js').State} State */
/** @typedef {import('./items.js').FocusTarget} FocusTarget */

const FIELDS = { name: { input: 'name', error: 'name-error' }, date: { input: 'date', error: 'date-error' } };

function span(doc, className, text) {
  const el = doc.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

/**
 * Rules 24, 25: rebuild the list in display order and toggle the empty message.
 * @param {HTMLUListElement} list
 * @param {State} state
 * @param {string} today IsoDate
 * @param {string} [locale]
 * @returns {number[]} the ids in display order
 */
export function render(list, state, today, locale) {
  const doc = list.ownerDocument;
  const empty = doc.getElementById('empty');
  const sorted = sortItems(state.items);
  const rows = sorted.map((item) => {
    const status = statusFor(daysBetween(today, item.expiry));
    const li = doc.createElement('li');
    const info = doc.createElement('div');
    info.className = 'info';
    info.append(span(doc, 'name', item.name));
    // A text space before each badge keeps the reading order "Milk Expired Eat first".
    if (status.expired) info.append(doc.createTextNode(' '), span(doc, 'badge b-exp', 'Expired'));
    if (status.eatFirst) info.append(doc.createTextNode(' '), span(doc, 'badge b-eat', 'Eat first'));
    info.append(span(doc, 'left', status.phrase));
    info.append(span(doc, 'date', `Expiry date: ${formatDate(item.expiry, locale)}`));
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'remove';
    button.textContent = 'Remove';
    button.setAttribute('aria-label', `Remove ${item.name}`);
    button.setAttribute('data-id', String(item.id));
    li.append(info, button);
    return li;
  });
  list.replaceChildren(...rows);
  list.hidden = rows.length === 0;
  if (empty) empty.hidden = rows.length > 0;
  return sorted.map((i) => i.id);
}

function describedBy(input) {
  return (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
}

function showError(doc, field) {
  const { input: inputId, error: errorId } = FIELDS[field];
  const input = doc.getElementById(inputId);
  doc.getElementById(errorId).hidden = false;
  input.setAttribute('aria-invalid', 'true');
  const ids = describedBy(input);
  if (!ids.includes(errorId)) input.setAttribute('aria-describedby', [...ids, errorId].join(' '));
}

/**
 * Rule 13: hide the error, remove aria-invalid and the id from aria-describedby.
 * @param {Document} doc
 * @param {'name' | 'date'} field
 */
export function clearError(doc, field) {
  const { input: inputId, error: errorId } = FIELDS[field];
  const input = doc.getElementById(inputId);
  doc.getElementById(errorId).hidden = true;
  input.removeAttribute('aria-invalid');
  const ids = describedBy(input).filter((id) => id !== errorId);
  if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
  else input.removeAttribute('aria-describedby');
}

/**
 * Rule 13 failed submit: show each invalid field's error, clear each valid field's error.
 * @param {Document} doc
 * @param {{name?: string, date?: string}} errors
 */
export function showErrors(doc, errors) {
  for (const field of /** @type {const} */ (['name', 'date'])) {
    if (errors[field]) showError(doc, field);
    else clearError(doc, field);
  }
}

/**
 * Rule 21: replace the status region text.
 * @param {Document} doc
 * @param {string} text
 */
export function announce(doc, text) {
  doc.getElementById('status').textContent = text;
}

/**
 * Move focus to a Remove button by id, or to the Name field.
 * @param {Document} doc
 * @param {FocusTarget} target
 */
export function applyFocus(doc, target) {
  if (target.kind === 'remove') {
    const button = [...doc.querySelectorAll('#list button.remove')].find((b) => b.getAttribute('data-id') === String(target.id));
    if (button) {
      button.focus();
      return;
    }
  }
  doc.getElementById('name').focus();
}
