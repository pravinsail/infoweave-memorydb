export interface AppConfig {
	port: number;
	dbPath: string;
	embedding: {
		provider: 'local';
		modelName: string;
		dim: number;
	};
}

export const config: AppConfig = {
	port: Number(process.env.PORT ?? 8080),
	dbPath: process.env.MEMORY_DB_PATH ?? 'memory.db',
	embedding: {
		provider: 'local',
		modelName: process.env.EMBED_MODEL ?? 'deterministic-stub-384',
		dim: Number(process.env.EMBED_DIM ?? 384)
	}
};


