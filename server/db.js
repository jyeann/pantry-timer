// Open the SQLite database (design.md Data model, Failure modes): pragmas on every connection, then migrations.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from './migrations.js';

/**
 * @param {string} dbPath file path or ':memory:'
 * @param {{nowIso: () => string}} options nowIso from the injected clock (Rule 34)
 * @returns {DatabaseSync}
 */
export function openDatabase(dbPath, { nowIso }) {
  const memory = dbPath === ':memory:';
  if (!memory) fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('PRAGMA busy_timeout = 5000');
    if (!memory) db.exec('PRAGMA journal_mode = WAL');
    migrate(db, nowIso());
  } catch (err) {
    db.close();
    throw err;
  }
  return db;
}
