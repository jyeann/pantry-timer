// Sync announcements (design.md Rule 76; ux.md J9). Pure. The wording is NEW copy (design.md Open question 10).
import { SYNC } from './copy.js';

/**
 * Changes between two server lists, as seen by this tab.
 * @param {Array<{id: number, name: string, expiry: string, addedBy: string | null}>} before
 * @param {Array<{id: number, name: string, expiry: string, addedBy: string | null}>} after
 * @returns {Array<{kind: 'added', by: string | null} | {kind: 'removed'} | {kind: 'changed'}>}
 */
export function diffLists(before, after) {
  const old = new Map(before.map((i) => [i.id, i]));
  const now = new Set(after.map((i) => i.id));
  const added = [];
  const changed = [];
  for (const i of after) {
    const o = old.get(i.id);
    if (!o) added.push({ kind: 'added', by: i.addedBy ?? null });
    else if (o.name !== i.name || o.expiry !== i.expiry) changed.push({ kind: 'changed' });
  }
  const removed = before.filter((i) => !now.has(i.id)).map(() => ({ kind: 'removed' }));
  return [...added, ...removed, ...changed];
}

/**
 * One sentence for a batch of changes; '' when there are none.
 * @param {ReturnType<typeof diffLists>} changes
 */
export function syncSummary(changes) {
  if (!changes.length) return '';
  const added = changes.filter((c) => c.kind === 'added');
  const removed = changes.filter((c) => c.kind === 'removed').length;
  const changedCount = changes.filter((c) => c.kind === 'changed').length;
  const parts = [];
  if (added.length) {
    const by = new Set(added.map((c) => c.by));
    const only = by.size === 1 ? [...by][0] : null;
    parts.push(SYNC.added(added.length, only));
  }
  if (removed) parts.push(SYNC.removed(removed));
  if (changedCount) parts.push(SYNC.changed(changedCount));
  return SYNC.sentence(parts);
}
