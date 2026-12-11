import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const DEFAULT_DB_PATH = './data/app.db';

let defaultDb = null;

export function resolveDbPath(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  return dbPath || DEFAULT_DB_PATH;
}

export function openDb(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  const target = resolveDbPath(dbPath);
  const isMemory = target === ':memory:' || target.startsWith('file::memory:');

  if (!isMemory) {
    const dir = path.dirname(path.resolve(target));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(target);
  if (!isMemory) {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');

  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);

  return db;
}

export function getDb() {
  if (!defaultDb) {
    defaultDb = openDb();
  }
  return defaultDb;
}

export function closeDefaultDb() {
  if (defaultDb) {
    defaultDb.close();
    defaultDb = null;
  }
}

export function resetData(db) {
  db.transaction(() => {
    db.prepare('DELETE FROM alert_history').run();
    db.prepare('DELETE FROM alert_evidence').run();
    db.prepare('DELETE FROM alerts').run();
    db.prepare('DELETE FROM events').run();
    db.prepare('DELETE FROM baselines').run();
    db.prepare('DELETE FROM ingest_log').run();
    db.prepare('DELETE FROM app_state').run();
  })();
}
