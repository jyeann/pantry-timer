// Versioned JSON storage (design.md Rules 14 to 19). No DOM; storage is reached only through getStorage().
import { isValidIsoDate } from './dates.js';
import { normaliseName } from './items.js';

/** @typedef {import('./items.js').State} State */
/** @typedef {{state: State, mode: 'ok' | 'blocked', unreadable: boolean}} LoadResult */

export const STORAGE_KEY = 'pantry-timer';
export const BACKUP_KEY = 'pantry-timer.corrupt';
export const PROBE_KEY = 'pantry-timer.probe';
const VERSION = 1;

const emptyState = () => ({ nextId: 1, items: [] });
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isPositiveId = (v) => Number.isSafeInteger(v) && v > 0;

function readItem(raw) {
  if (!isPlainObject(raw)) return null;
  const keys = Object.keys(raw).sort();
  if (keys.length !== 3 || keys[0] !== 'expiry' || keys[1] !== 'id' || keys[2] !== 'name') return null;
  const { id, name, expiry } = raw;
  if (!isPositiveId(id)) return null;
  if (typeof name !== 'string' || name === '' || normaliseName(name) !== name) return null;
  if (!isValidIsoDate(expiry)) return null;
  return { id, name, expiry };
}

/** Validate a parsed value (Rule 15); returns the state or null. */
function readState(value) {
  if (!isPlainObject(value) || value.version !== VERSION) return null;
  if (!Array.isArray(value.items) || !isPositiveId(value.nextId)) return null;
  // nextId must leave room to grow: incrementing MAX_SAFE_INTEGER gives an unsafe id.
  if (value.nextId >= Number.MAX_SAFE_INTEGER) return null;
  const items = [];
  const ids = new Set();
  for (const raw of value.items) {
    const item = readItem(raw);
    if (!item || ids.has(item.id) || item.id >= value.nextId) return null;
    ids.add(item.id);
    items.push(item);
  }
  items.sort((a, b) => a.id - b.id);
  return { nextId: value.nextId, items };
}

/**
 * Rule 15. A missing key is a normal first visit; anything else that fails validation is unreadable.
 * @param {string | null} raw
 * @returns {{state: State, unreadable: boolean}}
 */
export function parseStored(raw) {
  if (raw === null) return { state: emptyState(), unreadable: false };
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    return { state: emptyState(), unreadable: true };
  }
  const state = readState(value);
  return state ? { state, unreadable: false } : { state: emptyState(), unreadable: true };
}

/**
 * Rule 14: version 1 JSON, items in id order.
 * @param {State} state
 * @returns {string}
 */
export function serialise(state) {
  const items = [...state.items]
    .sort((a, b) => a.id - b.id)
    .map(({ id, name, expiry }) => ({ id, name, expiry }));
  return JSON.stringify({ version: VERSION, nextId: state.nextId, items });
}

/**
 * Rules 16 to 19.
 * @param {() => Storage} getStorage
 */
export function createStore(getStorage) {
  /** @type {'ok' | 'blocked'} */
  let mode = 'ok';
  /** @type {State} */
  let memory = emptyState();

  function storage() {
    const s = getStorage();
    if (!s) throw new Error('no storage');
    return s;
  }

  function backup(s, raw) {
    try {
      if (s.getItem(BACKUP_KEY) === null) s.setItem(BACKUP_KEY, raw);
    } catch {
      // Best effort (Rule 16).
    }
  }

  /** @returns {LoadResult} */
  function load() {
    let s;
    let parsed;
    let raw;
    try {
      s = storage();
      raw = s.getItem(STORAGE_KEY);
      parsed = parseStored(raw);
    } catch {
      mode = 'blocked';
      memory = emptyState();
      return { state: memory, mode, unreadable: false };
    }
    if (parsed.unreadable) backup(s, raw);
    memory = parsed.state;
    try {
      s.setItem(PROBE_KEY, '1');
      s.removeItem(PROBE_KEY);
      mode = 'ok';
    } catch {
      mode = 'blocked';
    }
    return { state: memory, mode, unreadable: parsed.unreadable };
  }

  /**
   * @param {State} state
   * @returns {boolean} false when saving failed
   */
  function save(state) {
    memory = state;
    if (mode !== 'ok') return false;
    try {
      storage().setItem(STORAGE_KEY, serialise(state));
      return true;
    } catch {
      mode = 'blocked';
      return false;
    }
  }

  /**
   * Rule 19: re-read before each change in ok mode, then save.
   * @param {(s: State) => State} fn
   * @returns {State}
   */
  function mutate(fn) {
    let base = memory;
    if (mode === 'ok') {
      try {
        const fresh = parseStored(storage().getItem(STORAGE_KEY));
        if (!fresh.unreadable) base = fresh.state;
      } catch {
        // Keep the in-memory state.
      }
    }
    const next = fn(base);
    save(next);
    return next;
  }

  return {
    load,
    save,
    mutate,
    /** Current mode: 'ok' or 'blocked'. */
    get mode() {
      return mode;
    },
  };
}
