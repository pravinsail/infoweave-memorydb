import Fastify from 'fastify';
import { z } from 'zod';
import { config } from './config.js';
import { openDatabase } from './db.js';
import { LocalEmbeddingProvider } from './embeddings/LocalEmbeddingProvider.js';
import { MemoryService, type MemoryInput } from './services/MemoryService.js';

const fastify = Fastify({ logger: true });

// Shared singletons
const db = openDatabase();
const embeddingProvider = new LocalEmbeddingProvider();
const memoryService = new MemoryService(db, embeddingProvider);

fastify.get('/health', async () => {
	return { status: 'ok' };
});

// Schemas
const memoryBodySchema = z.object({
	id: z.string().optional(),
	text: z.string().min(1),
	metadata: z.record(z.any()).optional()
});

const searchBodySchema = z.object({
	query: z.string().min(1),
	top_k: z.number().int().positive().max(1000).optional()
});

fastify.post('/api/memories', async (req, reply) => {
	const parsed = memoryBodySchema.safeParse(req.body);
	if (!parsed.success) {
		return reply.code(400).send({ error: 'invalid_body', details: parsed.error.flatten() });
	}
	const body = parsed.data as MemoryInput;
	const rec = await memoryService.createOrUpdateMemory(body);
	return rec;
});

fastify.get('/api/memories/:id', async (req, reply) => {
	const id = (req.params as any).id as string;
	const rec = await memoryService.getMemory(id);
	if (!rec) return reply.code(404).send({ error: 'not_found' });
	return rec;
});

fastify.delete('/api/memories/:id', async (req, reply) => {
	const id = (req.params as any).id as string;
	const rec = await memoryService.getMemory(id);
	if (!rec) return reply.code(404).send({ error: 'not_found' });
	await memoryService.deleteMemory(id);
	return { status: 'ok' };
});

fastify.post('/api/search', async (req, reply) => {
	const parsed = searchBodySchema.safeParse(req.body);
	if (!parsed.success) {
		return reply.code(400).send({ error: 'invalid_body', details: parsed.error.flatten() });
	}
	const { query, top_k } = parsed.data;
	const res = await memoryService.searchMemories(query, top_k ?? 10);
	return {
		query,
		hits: res.hits.map((h) => ({
			id: h.memory.id,
			score: h.score,
			text: h.memory.text,
			metadata: h.memory.metadata ?? null
		}))
	};
});

fastify
	.listen({ port: config.port, host: '0.0.0.0' })
	.then((addr) => {
		fastify.log.info(`HTTP server listening at ${addr}`);
	})
	.catch((err) => {
		fastify.log.error(err);
		process.exit(1);
	});


