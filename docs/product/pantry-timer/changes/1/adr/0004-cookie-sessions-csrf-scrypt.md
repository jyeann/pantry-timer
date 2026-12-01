# ADR-0004: Server sessions in an HttpOnly SameSite=Strict cookie, CSRF tokens, scrypt passwords

## Context
Accounts are real (brief SC2 to SC5, SC20) even though everything is local. The JSON API is called from same-origin pages. Requirements:
- passwords hashed with a built-in KDF;
- constant-time comparisons;
- 30-day sessions;
- CSRF protection;
- no session fixation;
- reset tokens stored only as hashes;
- enumeration-safe sign-in and reset;
- rate-limited sign-in;
- logs that never hold secrets.

## Decision
- **Passwords.** scrypt (N=32768, r=8, p=1, a 64-byte key, a 16-byte salt, maxmem 64 MiB). Parameters live in the stored string. Checked with `timingSafeEqual`. Unknown emails run against a dummy hash.
- **Sessions.**
  - An opaque 32-byte random token in `pt_session` (HttpOnly; SameSite=Strict; Path=/; Max-Age 30 days). Production adds `Secure` and `__Host-`.
  - The database stores SHA-256 of the token.
  - Expiry slides: 30 days from the last use.
  - A new token on sign-up, sign-in, password change and reset; all other sessions revoked on password change and reset.
- **CSRF.**
  - Host allowlist and Origin (or `Sec-Fetch-Site: same-origin`) on every write.
  - JSON content type on bodies.
  - A per-session `X-CSRF-Token`, compared in constant time.
  - SameSite=Strict as a further layer.
- **Tokens.**
  - Reset: hash only, 60 minutes, single use, older ones voided.
  - Unsubscribe: hash only, 60 days.
  - Emailed invites: hash only, 7 days.
- **Rate limits.** In memory with an injected clock. The 5th sign-in failure in 60 s locks that email for 60 s (ux.md J4.5).
- **Logs.** Route patterns only. No query strings, bodies or secrets.

## Consequences
- **Positive:**
  - Tokens cannot be read by scripts, so an XSS bug cannot steal the session.
  - Instant revocation, because sessions live in the database.
  - No crypto dependency.
  - Every rule is testable through HTTP.
- **Negative:**
  - There is a database lookup per request.
  - Strict cookies are not sent when a user arrives from a link in another site (such as webmail), so they see sign-in once.
  - In-memory rate limits reset on restart and do not work across instances.
  - Sign-up still reveals existing emails, because ux.md J3 requires it.
- **Alternatives considered:**
  - JWT in localStorage: readable by XSS and hard to revoke.
  - Argon2id: better, but needs a native dependency.
  - The double-submit cookie pattern: needs a cookie scripts can read, which the session token approach avoids.
  - SameSite=Lax: friendlier for email links, but Strict was required.

## Status
Accepted (dark run, LEAD decision; owner not asked). Needs `security-reviewer` before any real user.

## Date
2026-12-01
