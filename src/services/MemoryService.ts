import type { SQLite, DbEmbeddingRow, DbMemoryRow } from '../db.js';
import { cosineSimilarity } from '../embeddings/vectorMath.js';
import { EmbeddingProvider } from '../embeddings/EmbeddingProvider.js';
import crypto from 'node:crypto';

export interface MemoryInput {
	id?: string;
	text: string;
	metadata?: Record<string, any>;
}

export interface MemoryRecord {
	id: string;
	text: string;
	metadata?: Record<string, any>;
	createdAt: Date;
	updatedAt: Date;
}

function rowToRecord(row: DbMemoryRow): MemoryRecord {
	return {
		id: row.id,
		text: row.text,
		metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at)
	};
}

export class MemoryService {
	private readonly db: SQLite;
	private readonly embeddings: EmbeddingProvider;
	private readonly insertMemStmt;
	private readonly updateMemStmt;
	private readonly getMemStmt;
	private readonly delMemStmt;
	private readonly upsertEmbedStmt;
	private readonly allEmbeddingsStmt;

	constructor(db: SQLite, embeddingProvider: EmbeddingProvider) {
		this.db = db;
		this.embeddings = embeddingProvider;

		this.insertMemStmt = this.db.prepare(`
      INSERT INTO memories (id, text, metadata, created_at, updated_at)
      VALUES (@id, @text, @metadata, @created_at, @updated_at)
    `);
		this.updateMemStmt = this.db.prepare(`
      UPDATE memories SET text=@text, metadata=@metadata, updated_at=@updated_at
      WHERE id=@id
    `);
		this.getMemStmt = this.db.prepare<unknown[], DbMemoryRow>(`
      SELECT * FROM memories WHERE id = ?
    `);
		this.delMemStmt = this.db.prepare(`
      DELETE FROM memories WHERE id = ?
    `);
		this.upsertEmbedStmt = this.db.prepare(`
      INSERT INTO embeddings (memory_id, vector, dim, model, created_at)
      VALUES (@memory_id, @vector, @dim, @model, @created_at)
      ON CONFLICT(memory_id) DO UPDATE SET
        vector=excluded.vector,
        dim=excluded.dim,
        model=excluded.model,
        created_at=excluded.created_at
    `);
		this.allEmbeddingsStmt = this.db.prepare<unknown[], DbEmbeddingRow>(`
      SELECT * FROM embeddings
    `);
	}

	async createOrUpdateMemory(input: MemoryInput): Promise<MemoryRecord> {
		const now = Date.now();
		const id = input.id ?? crypto.randomUUID();
		const existing = this.getMemStmt.get(id);
		const metadataJson = input.metadata ? JSON.stringify(input.metadata) : null;

		if (existing) {
			this.updateMemStmt.run({
				id,
				text: input.text,
				metadata: metadataJson,
				updated_at: now
			});
		} else {
			this.insertMemStmt.run({
				id,
				text: input.text,
				metadata: metadataJson,
				created_at: now,
				updated_at: now
			});
		}

		// Embed and upsert embedding
		const [vec] = await this.embeddings.embed([input.text]);
		this.upsertEmbedStmt.run({
			memory_id: id,
			vector: JSON.stringify(vec),
			dim: this.embeddings.dim,
			model: this.embeddings.name,
			created_at: now
		});

		const row = this.getMemStmt.get(id)!;
		return rowToRecord(row);
	}

	async deleteMemory(id: string): Promise<void> {
		this.delMemStmt.run(id);
	}

	async getMemory(id: string): Promise<MemoryRecord | null> {
		const row = this.getMemStmt.get(id);
		return row ? rowToRecord(row) : null;
	}

	async searchMemories(query: string, topK: number): Promise<{
		queryVector: number[];
		hits: Array<{ memory: MemoryRecord; score: number }>;
	}> {
		const [qv] = await this.embeddings.embed([query]);
		const embedRows = this.allEmbeddingsStmt.all();
		const scored: Array<{ id: string; score: number }> = [];
		for (const er of embedRows) {
			const v: number[] = JSON.parse(er.vector);
			if (v.length !== this.embeddings.dim) continue;
			const score = cosineSimilarity(qv, v);
			scored.push({ id: er.memory_id, score });
		}
		scored.sort((a, b) => b.score - a.score);
		const top = scored.slice(0, Math.max(0, topK ?? 10));
		const hits: Array<{ memory: MemoryRecord; score: number }> = [];
		for (const s of top) {
			const row = this.getMemStmt.get(s.id);
			if (!row) continue;
			hits.push({ memory: rowToRecord(row), score: s.score });
		}
		return { queryVector: qv, hits };
	}
}


