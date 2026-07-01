import { EmbeddingProvider } from './EmbeddingProvider.js';
import { normalizeL2 } from './vectorMath.js';
import { config } from '../config.js';

// Deterministic token hashing into fixed-size vector space (no network, no model).
// Simple FNV-1a 32-bit hash adapted for JS, then modulo dim for bucketing.
function fnv1a(str: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) {
		hash ^= str.charCodeAt(i);
		hash = (hash >>> 0) * 0x01000193;
	}
	return hash >>> 0;
}

export class LocalEmbeddingProvider implements EmbeddingProvider {
	public readonly name = 'local';
	public readonly dim: number;
	private readonly modelName: string;

	constructor(dim = config.embedding.dim, modelName = config.embedding.modelName) {
		this.dim = dim;
		this.modelName = modelName;
	}

	async embed(texts: string[]): Promise<number[][]> {
		return texts.map((t) => this.embedOne(t));
	}

	private embedOne(text: string): number[] {
		const vec = new Array<number>(this.dim).fill(0);
		const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
		if (tokens.length === 0) return vec;
		for (const tok of tokens) {
			const h = fnv1a(tok);
			const idx = h % this.dim;
			// Signed contribution using another hash bit
			const sign = ((h >>> 1) & 1) === 1 ? 1 : -1;
			vec[idx] += sign * 1.0;
		}
		return normalizeL2(vec);
	}
}


