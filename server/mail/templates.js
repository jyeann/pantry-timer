// Email templates (design.md Rule 90). Plain text only; no template ever receives a password.
import { RESET_MAIL } from '../../src/shared/copy.js';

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
