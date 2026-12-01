// Pure item input and list operations (design.md Rules 6 to 10, 12).
import { isValidIsoDate } from './dates.js';

/** @typedef {{id: number, name: string, expiry: string}} Item */
/** @typedef {{nextId: number, items: Item[]}} State */
/** @typedef {{kind: 'remove', id: number} | {kind: 'name'}} FocusTarget */

export const NAME_ERROR = 'Enter a name for the item.';
export const DATE_ERROR = 'Choose an expiry date.';
export const MAX_NAME_LENGTH = 100;

const CONTROL_RE = /\p{Cc}/gu;

/**
 * Rule 7: strip controls, trim, cap at 100 code points, trim again.
 * @param {string} raw
 * @returns {string}
 */
export function normaliseName(raw) {
  const s = String(raw ?? '').replace(CONTROL_RE, '').trim();
  return Array.from(s).slice(0, MAX_NAME_LENGTH).join('').trim();
}

/**
 * Rules 8 and 9.
 * @param {string} rawName
 * @param {string} rawDate
 * @returns {{ok: true, name: string, expiry: string} | {ok: false, errors: {name?: string, date?: string}}}
 */
export function validateInput(rawName, rawDate) {
  const name = normaliseName(rawName);
  const errors = {};
  if (name === '') errors.name = NAME_ERROR;
  if (!isValidIsoDate(rawDate)) errors.date = DATE_ERROR;
  if (errors.name || errors.date) return { ok: false, errors };
  return { ok: true, name, expiry: rawDate };
}

/**
 * Rule 6: expiry ascending, then id ascending. Returns a new array.
 * @param {Item[]} items
 * @returns {Item[]}
 */
export function sortItems(items) {
  return [...items].sort((a, b) => {
    if (a.expiry !== b.expiry) return a.expiry < b.expiry ? -1 : 1;
    return a.id - b.id;
  });
}

/**
 * Rule 10: the new item gets state.nextId; nextId then increases by 1.
 * @param {State} state
 * @param {string} name
 * @param {string} expiry
 * @returns {{state: State, item: Item}}
 */
export function addItem(state, name, expiry) {
  const item = { id: state.nextId, name, expiry };
  return { state: { nextId: state.nextId + 1, items: [...state.items, item] }, item };
}

/**
 * Rule 12: remove by id; nextId is kept so ids are never reused.
 * @param {State} state
 * @param {number} id
 * @returns {{state: State, removed: Item | null}}
 */
export function removeItem(state, id) {
  const removed = state.items.find((i) => i.id === id) ?? null;
  return { state: { nextId: state.nextId, items: state.items.filter((i) => i.id !== id) }, removed };
}

/**
 * Rule 12: next row, else previous row, else the Name field.
 * @param {number[]} sortedIds display order before removal
 * @param {number} removedId
 * @returns {FocusTarget}
 */
export function focusAfterRemove(sortedIds, removedId) {
  const index = sortedIds.indexOf(removedId);
  if (index === -1 || sortedIds.length === 1) return { kind: 'name' };
  if (index < sortedIds.length - 1) return { kind: 'remove', id: sortedIds[index + 1] };
  return { kind: 'remove', id: sortedIds[index - 1] };
}
