// Form errors, error summary and show/hide password (design.md Rule 80, base Rule 13 generalised; ux.md J3,
// Accessibility "Forms"). Text reaches the DOM through textContent only (base Rule 20).
import { fieldMessage, FORM } from '../shared/copy.js';

const errorId = (inputId) => `${inputId}-error`;

function describedBy(input) {
  return (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
}

function setDescribedBy(input, ids) {
  if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
  else input.removeAttribute('aria-describedby');
}

/** Show `message` under the field `<inputId>-error`, mark the field invalid and link the error after its hint. */
export function setFieldError(doc, inputId, message) {
  const input = doc.getElementById(inputId);
  const err = doc.getElementById(errorId(inputId));
  if (!input || !err) return;
  err.textContent = message;
  err.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  const ids = describedBy(input);
  if (!ids.includes(err.id)) setDescribedBy(input, [...ids, err.id]);
}

/** Hide and empty the errors of these fields. */
export function clearFieldErrors(doc, inputIds) {
  for (const inputId of inputIds) {
    const input = doc.getElementById(inputId);
    const err = doc.getElementById(errorId(inputId));
    if (err) { err.textContent = ''; err.hidden = true; }
    if (input) {
      input.removeAttribute('aria-invalid');
      setDescribedBy(input, describedBy(input).filter((id) => id !== errorId(inputId)));
    }
  }
}

/**
 * Error summary (Rule 80): only for 2 or more errors; h2 "There are N problems" and one link per field.
 * @param {Document} doc
 * @param {HTMLElement} summary container with role="alert" in the HTML
 * @param {Array<{inputId: string, message: string}>} items
 */
export function renderSummary(doc, summary, items) {
  if (items.length < 2) {
    summary.replaceChildren();
    summary.hidden = true;
    return;
  }
  const h2 = doc.createElement('h2');
  h2.textContent = FORM.problems(items.length);
  const ul = doc.createElement('ul');
  for (const item of items) {
    const li = doc.createElement('li');
    const a = doc.createElement('a');
    a.setAttribute('href', `#${item.inputId}`);
    a.textContent = item.message;
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const input = doc.getElementById(item.inputId);
      if (input) input.focus();
    });
    li.append(a);
    ul.append(li);
  }
  summary.replaceChildren(h2, ul);
  summary.hidden = false;
}

/**
 * After a failed submit (ux.md J3.6, Rule 80): clear old errors, show the new ones and the summary,
 * clear the password inputs, and focus the first invalid field.
 * @param {Document} doc
 * @param {{summary: HTMLElement, fieldIds: string[], clear: HTMLInputElement[]}} form
 * @param {Array<{inputId: string, message: string}>} items
 */
export function showProblems(doc, { summary, fieldIds, clear }, items) {
  clearFieldErrors(doc, fieldIds);
  for (const item of items) setFieldError(doc, item.inputId, item.message);
  renderSummary(doc, summary, items);
  if (!items.length) return;
  for (const input of clear) input.value = '';
  const first = doc.getElementById(items[0].inputId);
  if (first) first.focus();
}

/**
 * Shared problems ({field, code, params}) to summary items with copy.js messages.
 * @param {Array<{field: string, code: string, params?: object}>} problems
 * @param {Record<string, string>} [ids] field name to input id; defaults to the field name
 */
export function problemItems(problems, ids = {}) {
  return problems.map((p) => ({ inputId: ids[p.field] ?? p.field, message: fieldMessage(p.field, p.code, p.params) }));
}

/** "Show password" toggle: the label stays the same; aria-pressed carries the state (ux.md Forms). */
export function wireShowHide(button, input) {
  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', show ? 'true' : 'false');
  });
}

/**
 * Typed confirmation (Rule 80; ux.md Accessibility "Typed confirmation"): the button keeps aria-disabled="true"
 * (still focusable) until the field matches `value` exactly; the hint "Type exactly <value> to continue." stays
 * visible. Pressing the button with a mismatch shows `mismatch` under the field (`<input id>-error`).
 * @param {{doc: Document, input: HTMLInputElement, button: HTMLElement, hint: HTMLElement, value: string,
 *   mismatch: string, onConfirm: () => unknown}} options
 * @returns {{sync: () => void}}
 */
export function wireTypedConfirmation({ doc, input, button, hint, value, mismatch, onConfirm }) {
  hint.textContent = FORM.typeExactly(value);
  hint.hidden = false;
  const sync = () => {
    if (input.value === value) button.removeAttribute('aria-disabled');
    else button.setAttribute('aria-disabled', 'true');
  };
  input.addEventListener('input', sync);
  button.addEventListener('click', (e) => {
    e.preventDefault();
    if (input.value !== value) {
      setFieldError(doc, input.id, mismatch);
      input.focus();
      return;
    }
    clearFieldErrors(doc, [input.id]);
    onConfirm();
  });
  sync();
  return { sync };
}
