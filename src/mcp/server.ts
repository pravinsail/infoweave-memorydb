import { openDatabase } from '../db.js';
import { LocalEmbeddingProvider } from '../embeddings/LocalEmbeddingProvider.js';
import { MemoryService } from '../services/MemoryService.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

// Initialize core services (reuse if embedding in same process as HTTP)
const db = openDatabase();
const embeddingProvider = new LocalEmbeddingProvider();
const memoryService = new MemoryService(db, embeddingProvider);

const server = new McpServer({
	name: 'local-memorydb-mcp',
	version: '0.1.0'
});

function toResult(payload: unknown) {
	return {
		content: [{ type: 'text' as const, text: JSON.stringify(payload) }]
	};
}

server.registerTool(
	'memory.add',
	{
		description: 'Create or update a memory entry',
		inputSchema: {
			id: z.string().optional(),
			text: z.string(),
			metadata: z.record(z.any()).optional()
		}
	},
	async ({ id, text, metadata }) => {
		const rec = await memoryService.createOrUpdateMemory({ id, text, metadata });
		return toResult({
			status: 'ok',
			memory: { id: rec.id, text: rec.text, metadata: rec.metadata ?? null }
		});
	}
);

server.registerTool(
	'memory.get',
	{
		description: 'Get a memory by id',
		inputSchema: {
			id: z.string()
		}
	},
	async ({ id }) => {
		const rec = await memoryService.getMemory(id);
		if (!rec) return toResult({ status: 'not_found' });
		return toResult({
			status: 'ok',
			memory: { id: rec.id, text: rec.text, metadata: rec.metadata ?? null }
		});
	}
);

server.registerTool(
	'memory.search',
	{
		description: 'Search memories by semantic similarity',
		inputSchema: {
			query: z.string(),
			top_k: z.number().int().positive().optional()
		}
	},
	async ({ query, top_k }) => {
		const res = await memoryService.searchMemories(query, top_k ?? 10);
		return toResult({
			query,
			hits: res.hits.map((h) => ({
				id: h.memory.id,
				score: h.score,
				text: h.memory.text,
				metadata: h.memory.metadata ?? null
			}))
		});
	}
);

const transport = new StdioServerTransport();
await server.connect(transport);
