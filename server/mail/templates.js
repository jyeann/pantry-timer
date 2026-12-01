// Email templates (design.md Rule 90). Plain text only; no template ever receives a password.
import { RESET_MAIL, INVITE_MAIL, REMINDER_MAIL } from '../../src/shared/copy.js';

/** @param {{to: string, token: string}} p */
export function passwordResetMessage({ to, token }) {
  return {
    kind: 'password_reset',
    to,
    subject: RESET_MAIL.subject,
    text: RESET_MAIL.text,
    links: [{ text: RESET_MAIL.link, href: `/reset?token=${token}` }],
  };
}

/** Emailed invite (Rule 65): the link carries the raw token; only its SHA-256 is stored. */
export function inviteMessage({ to, token, ownerLabel, householdName }) {
  return {
    kind: 'invite',
    to,
    subject: INVITE_MAIL.subject(householdName),
    text: INVITE_MAIL.text(ownerLabel, householdName),
    links: [{ text: INVITE_MAIL.link, href: `/join/${token}` }],
  };
}

/** Daily reminder (Rules 88, 90): one line per due item, ending with the unsubscribe link. */
export function reminderMessage({ to, lines, token }) {
  const href = `/reminders/off?token=${token}`;
  return {
    kind: 'reminder',
    to,
    subject: REMINDER_MAIL.subject(lines.length),
    text: `${REMINDER_MAIL.intro}\n\n${lines.join('\n')}\n`,
    links: [{ text: REMINDER_MAIL.link, href }],
    headers: { 'List-Unsubscribe': `<${href}>` },
  };
}
