// Entry: wires clock, store and view (design.md Rules 11, 12, 13, 17, 18, 21, 23, 26, 27). Never imported by unit tests.
import { todayIso, daysBetween, resetDateFormatters } from './dates.js';
import { statusFor } from './status.js';
import { validateInput, addItem, removeItem, focusAfterRemove } from './items.js';
import { createStore } from './storage.js';
import { render, showErrors, clearError, announce, applyFocus } from './view.js';

const STORAGE_NOTE = 'Your list is saved only in this browser on this device. Clearing your browser data deletes it.';
const BLOCKED_NOTE = 'This browser is not letting the page save. Your list will be lost when you close this tab.';
const UNREADABLE = 'Your saved list could not be read, so it starts empty.';
const UNREADABLE_DELAY_MS = 250;
/** Fallback when the row is no longer in this tab's state. Not in the ux.md copy table. */
const ITEM_REMOVED_FALLBACK = 'Item removed.';

/**
 * @param {{now?: () => Date, getStorage?: () => Storage, doc?: Document, locale?: string}} [options]
 */
export function createApp({ now = () => new Date(), getStorage = () => globalThis.localStorage, doc = document, locale = undefined } = {}) {
  const form = doc.getElementById('add-form');
  const nameInput = /** @type {HTMLInputElement} */ (doc.getElementById('name'));
  const dateInput = /** @type {HTMLInputElement} */ (doc.getElementById('date'));
  const list = /** @type {HTMLUListElement} */ (doc.getElementById('list'));
  const note = doc.getElementById('note');
  const unreadableNote = doc.getElementById('unreadable');

  const store = createStore(getStorage);
  const loaded = store.load();
  let state = loaded.state;
  let sortedIds = [];

  const today = () => todayIso(now());
  const draw = () => { sortedIds = render(list, state, today(), locale); };
  const updateNote = () => { note.textContent = store.mode === 'blocked' ? BLOCKED_NOTE : STORAGE_NOTE; };

  function onSubmit(event) {
    event.preventDefault();
    const result = validateInput(nameInput.value, dateInput.value);
    if (!result.ok) {
      showErrors(doc, result.errors);
      (result.errors.name ? nameInput : dateInput).focus();
      return;
    }
    const { name, expiry } = result;
    state = store.mutate((s) => addItem(s, name, expiry).state);
    draw();
    nameInput.value = '';
    dateInput.value = '';
    clearError(doc, 'name');
    clearError(doc, 'date');
    unreadableNote.hidden = true; // Rule 15: the visible unreadable note goes after the next successful add
    updateNote();
    announce(doc, `Added ${name}, ${statusFor(daysBetween(today(), expiry)).phrase}.`);
    nameInput.focus();
  }

  function onRemove(event) {
    const button = event.target instanceof Element ? event.target.closest('button.remove') : null;
    if (!button || !list.contains(button)) return;
    const id = Number(button.getAttribute('data-id'));
    const name = state.items.find((i) => i.id === id)?.name;
    const target = focusAfterRemove(sortedIds, id);
    state = store.mutate((s) => removeItem(s, id).state);
    draw();
    updateNote();
    announce(doc, name === undefined ? ITEM_REMOVED_FALLBACK : `Removed ${name}.`);
    applyFocus(doc, target);
  }

  function onInput(field) {
    return (event) => {
      if (event.target.value !== '') clearError(doc, field);
    };
  }

  function onVisibility() {
    if (doc.visibilityState !== 'visible') return;
    const active = doc.activeElement;
    const focusedId = active && active.matches?.('#list button.remove') ? Number(active.getAttribute('data-id')) : null;
    resetDateFormatters(); // the device may have changed time zone while the tab was hidden
    draw();
    if (focusedId !== null && sortedIds.includes(focusedId)) applyFocus(doc, { kind: 'remove', id: focusedId });
  }

  // Rule 27: one synchronous pass.
  draw();
  updateNote();
  unreadableNote.hidden = !loaded.unreadable; // Rule 15: visible text, shown synchronously at start
  form.addEventListener('submit', onSubmit);
  list.addEventListener('click', onRemove);
  nameInput.addEventListener('input', onInput('name'));
  dateInput.addEventListener('input', onInput('date'));
  doc.addEventListener('visibilitychange', onVisibility);
  if (loaded.unreadable) setTimeout(() => announce(doc, UNREADABLE), UNREADABLE_DELAY_MS);

  return { store };
}

createApp();
