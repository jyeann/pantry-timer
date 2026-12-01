# ADR-0007: One household per user, soft-deleted items, ordered account-deletion cascade

## Context
The list belongs to a household of 2 to 6 people (brief). ux.md assumes one household per user (A8).
- Removed items need Undo (J6b) and conflict detection (J7.4).
- A deleted member's items stay, shown as "Added by a former member" (A4).
- An owner's deletion hands the household to the longest-standing member (brief open question 7).
- SC20 requires the user's own rows to be gone.
- The owner page must show the invite code again (J10).

## Decision
- **One household per user.** `memberships.user_id` is the primary key. A partial unique index allows one owner per household.
- **Items:**
  - They belong to `household_id`. `added_by_user_id`, `updated_by_user_id` and `deleted_by_user_id` are `ON DELETE SET NULL`.
  - DELETE is a soft delete (`deleted_at`), excluded from every read, and purged after 30 days.
  - Undo itself is client-side, as ux.md specifies: the DELETE is sent after 20 s. The soft delete gives the 410 "removed by another member", audit, and room for later recovery.
- **Account deletion** is one ordered transaction:
  1. Transfer ownership to the earliest `joined_at` member, or delete the household when the user is its only member.
  2. Delete sessions, tokens and membership.
  3. Anonymise audit targets.
  4. Delete the user.
- **Orphans.** A household left with no members (its only member joined elsewhere) is marked orphaned and purged after 30 days.
- **Audit.** Destructive actions write `audit_log` rows with ids, counts and dates only.
- **Invite codes.** Shared invite link codes (`ABCD-1234`, 7 days) are stored as is so the owner can see them again. Emailed invite tokens are stored only as hashes.

## Consequences
- **Positive:**
  - Isolation is a single `household_id` predicate.
  - No data is lost when members come and go.
  - Deletion is provable with a database query (AC-J20.4).
  - Removed items can be recovered within 30 days if a support feature is added.
- **Negative:**
  - A user cannot be in two households, such as home plus a parent's.
  - Soft-deleted rows add a filter to every query, enforced by a partial index and tests.
  - A stored raw invite code is a bearer secret for 7 days if the database leaks.
  - Orphan purge can surprise a user who joined another household.
- **Alternatives considered:**
  - Many-to-many memberships: more flexible, but more UI and isolation risk.
  - Hard delete: simpler, but no 410 detection and no recovery.
  - Deleting a departing user's items: contradicts "items stay" (A4).
  - Encrypting invite codes: needs a server key and key management.

## Status
Accepted (dark run, LEAD decision; owner not asked). The orphan and invite-code points are in design.md Open questions 7 and 8.

## Date
2026-12-01
