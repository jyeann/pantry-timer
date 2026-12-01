// Alert dialog (ux.md Accessibility "Dialogs"; design.md Module layout dialog.js): role="alertdialog", labelled by
// the question, described by the consequence, initial focus on the safe button, Tab wraps, background inert.
// Escape and the safe button close it and return focus to the opener. Text through textContent only.

let seq = 0;

/**
 * @param {Document} doc
 * @param {{opener: HTMLElement, title: string, text: string, safeLabel: string, actionLabel: string,
 *   onAction: () => unknown}} options onAction runs after the dialog has closed; it decides where focus goes
 * @returns {{element: HTMLElement, safe: HTMLButtonElement, action: HTMLButtonElement, close: (restoreFocus?: boolean) => void}}
 */
export function openAlertDialog(doc, { opener, title, text, safeLabel, actionLabel, onAction }) {
  seq += 1;
  const ids = { title: `dialog-title-${seq}`, text: `dialog-text-${seq}` };
  const element = doc.createElement('div');
  element.className = 'dialog';
  element.setAttribute('role', 'alertdialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-labelledby', ids.title);
  element.setAttribute('aria-describedby', ids.text);
  const h2 = doc.createElement('h2');
  h2.id = ids.title;
  h2.textContent = title;
  const p = doc.createElement('p');
  p.id = ids.text;
  p.textContent = text;
  const safe = doc.createElement('button');
  safe.setAttribute('type', 'button');
  safe.className = 'btn';
  safe.textContent = safeLabel;
  const action = doc.createElement('button');
  action.setAttribute('type', 'button');
  action.className = 'btn-quiet';
  action.textContent = actionLabel;
  const actions = doc.createElement('div');
  actions.className = 'actions';
  actions.append(safe, action);
  element.append(h2, p, actions);

  const madeInert = [];
  for (const child of [...doc.body.children]) {
    if (child.tagName === '#TEXT' || child.hasAttribute('inert') || child.getAttribute('role') === 'status') continue; // the status region stays exposed
    child.setAttribute('inert', '');
    madeInert.push(child);
  }
  doc.body.append(element);

  let open = true;
  function close(restoreFocus = true) {
    if (!open) return;
    open = false;
    element.remove();
    for (const child of madeInert) child.removeAttribute('inert');
    if (restoreFocus) opener.focus();
  }

  element.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      const active = doc.activeElement;
      if (e.shiftKey && active === safe) { e.preventDefault(); action.focus(); }
      else if (!e.shiftKey && active === action) { e.preventDefault(); safe.focus(); }
    }
  });
  safe.addEventListener('click', () => close());
  action.addEventListener('click', () => {
    close(false);
    onAction();
  });

  safe.focus();
  return { element, safe, action, close };
}
