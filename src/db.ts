import Database from 'better-sqlite3';
import { config } from './config.js';

export type SQLite = Database.Database;

export function openDatabase(): SQLite {
	const db = new Database(config.dbPath);
	db.pragma('journal_mode = WAL');
	ensureSchema(db);
	return db;
}

function ensureSchema(db: SQLite): void {
	db.exec(`
    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      metadata TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

	db.exec(`
    CREATE TABLE IF NOT EXISTS embeddings (
      memory_id TEXT PRIMARY KEY,
      vector TEXT NOT NULL,
      dim INTEGER NOT NULL,
      model TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
    );
  `);
}

export interface DbMemoryRow {
	id: string;
	text: string;
	metadata: string | null;
	created_at: number;
	updated_at: number;
}

export interface DbEmbeddingRow {
	memory_id: string;
	vector: string; // JSON stringified float array
	dim: number;
	model: string;
	created_at: number;
}


