// Dev outbox rendering (design.md Rules 90, 96; Security notes "XSS"): every value as text; an href only for the
// allowed root-relative patterns, anything else stays plain text.
import { OUTBOX_LINK_RE } from '../shared/paths.js';
import { OUTBOX_PAGE, DEV_CLOCK, SETTINGS, SERVER_ERROR, errorMessage } from '../shared/copy.js';

export const safeOutboxLink = (href) => typeof href === 'string' && OUTBOX_LINK_RE.test(href);

function line(doc, label, value, cls) {
  const p = doc.createElement('p');
  p.className = cls;
  p.textContent = `${label}: ${value}`;
  return p;
}

/**
 * @param {Document} doc
 * @param {{list: HTMLElement, empty: HTMLElement}} els
 * @param {Array<{id: string, createdAt: string, to: string, subject: string, text: string, links: Array<{text: string, href: string}>}>} messages
 */
export function renderOutbox(doc, { list, empty }, messages) {
  const items = messages.map((m) => {
    const li = doc.createElement('li');
    li.className = 'mail card pad';
    const h2 = doc.createElement('h2');
    h2.textContent = m.subject;
    const time = doc.createElement('time');
    time.setAttribute('datetime', m.createdAt);
    time.textContent = m.createdAt;
    const meta = doc.createElement('p');
    meta.className = 'meta';
    meta.append(time);
    const body = doc.createElement('pre');
    body.textContent = m.text;
    const links = doc.createElement('ul');
    for (const l of m.links ?? []) {
      const item = doc.createElement('li');
      if (safeOutboxLink(l.href)) {
        const a = doc.createElement('a');
        a.setAttribute('href', l.href);
        a.textContent = l.text;
        item.append(a);
      } else {
        item.textContent = l.text;
      }
      links.append(item);
    }
    li.append(h2, line(doc, OUTBOX_PAGE.to, m.to, 'to'), line(doc, OUTBOX_PAGE.subject, m.subject, 'subj'), meta, body, links);
    return li;
  });
  list.replaceChildren(...items);
  list.hidden = items.length === 0;
  empty.hidden = items.length > 0;
}

/** Result line for POST /dev/api/clock/advance-to-plan-end (Rule 63). */
export function advanceResultText(r) {
  if (r.status === 200 && r.body && typeof r.body.now === 'string') return DEV_CLOCK.advanced(r.body.now);
  const code = r.body && r.body.error ? r.body.error.code : 'server_error';
  return errorMessage(code, undefined, 'dev');
}

/** Rule 89: "Reminder job ran: N emails written." or the generic server error. */
export function reminderResultText(r) {
  return r.status === 200 && r.body && Number.isInteger(r.body.emailsWritten) ? SETTINGS.jobRan(r.body.emailsWritten) : SERVER_ERROR;
}
