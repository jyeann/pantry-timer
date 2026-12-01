// Local outbox MailTransport (design.md Rules 90, 96): JSON lines in PT_OUTBOX_PATH. Nothing is sent.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { OUTBOX_LINK_RE } from '../../src/shared/paths.js';

/** Root-relative links the outbox may carry (design.md Security notes "XSS"). */
export const safeLink = (href) => typeof href === 'string' && OUTBOX_LINK_RE.test(href);

/** Header values are stripped of \p{Cc} (Rule 90), so no header can be injected. */
export const stripControls = (s) => String(s ?? '').replace(/\p{Cc}/gu, '');

/**
 * @param {{path: string, clock: {nowIso: () => string}}} options
 */
export function createOutbox({ path: file, clock }) {
  return {
    /**
     * Append one message. Returns the stored record.
     * @param {{kind: 'password_reset' | 'invite' | 'reminder', to: string, subject: string, text: string,
     *   links?: Array<{text: string, href: string}>, headers?: Record<string, string>}} msg
     */
    write(msg) {
      const headers = {};
      for (const [k, v] of Object.entries(msg.headers ?? {})) headers[stripControls(k)] = stripControls(v);
      const record = {
        id: `msg_${randomBytes(9).toString('base64url')}`,
        createdAt: clock.nowIso(),
        kind: msg.kind,
        to: stripControls(msg.to),
        subject: stripControls(msg.subject),
        text: String(msg.text ?? ''),
        links: (msg.links ?? []).filter((l) => safeLink(l.href)).map((l) => ({ text: stripControls(l.text), href: l.href })),
        headers,
      };
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
      fs.appendFileSync(file, `${JSON.stringify(record)}\n`);
      return record;
    },
    /** Newest first; unreadable lines are skipped. */
    list() {
      let text;
      try {
        text = fs.readFileSync(file, 'utf8');
      } catch (err) {
        if (err.code === 'ENOENT') return [];
        throw err;
      }
      const out = [];
      for (const line of text.split('\n')) {
        if (!line) continue;
        try { out.push(JSON.parse(line)); } catch { /* skip a corrupt line */ }
      }
      return out.reverse();
    },
    clear() {
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
      fs.writeFileSync(file, '');
    },
  };
}
