# InfoWeave MemoryDB

> **Archived — no longer maintained.** This project is closed and will not receive further updates. The code remains public for reference.

A tiny, fully local vector memory store and MCP server that gives LLMs persistent, searchable long-term memory — no network calls, no external API keys, no vector database service required.

## Motivation

Most "give your LLM memory" solutions require standing up a hosted vector database and calling out to a cloud embedding API. This project explores the opposite end of the spectrum: how small and self-contained can a working semantic memory layer be? Everything — storage, embedding, and similarity search — runs in a single Node process against a local SQLite file, and is exposed both as a plain HTTP API and as an [MCP](https://modelcontextprotocol.io) server so any MCP-compatible client (Claude Desktop, agent frameworks, etc.) can plug in with a single stdio command.

## Key Features

- **Local-only storage** — memories and their embeddings are persisted in a single SQLite file (`better-sqlite3`, WAL mode). No external services.
- **Deterministic local embeddings** — a dependency-free FNV-1a hashing embedder maps text into a fixed-size vector space and L2-normalizes it. No model download, no GPU, no network call. (This is intentionally simple — see [Limitations](#limitations).)
- **Semantic search** — brute-force cosine similarity over all stored embeddings, ranked and top-k filtered.
- **HTTP API** — a small [Fastify](https://fastify.dev/) server exposing CRUD + search endpoints, with `zod`-validated request bodies.
- **MCP server** — the same memory operations exposed as MCP tools (`memory.add`, `memory.get`, `memory.search`) over stdio, so an LLM agent can read/write its own memory during a conversation.
- **Shared core** — both entry points (`server.ts` HTTP and `mcp/server.ts` MCP) sit on top of the same `MemoryService`, so behavior is consistent regardless of transport.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        HTTPClient[HTTP client / curl]
        MCPClient[MCP client<br/>e.g. Claude Desktop, agent]
    end

    subgraph InfoWeave MemoryDB
        HTTP[server.ts<br/>Fastify HTTP API]
        MCP[mcp/server.ts<br/>MCP stdio server]
        Service[MemoryService<br/>CRUD + search orchestration]
        Embed[LocalEmbeddingProvider<br/>FNV-1a hashing embedder]
        VecMath[vectorMath.ts<br/>cosine similarity / L2 normalize]
        DB[(SQLite<br/>memory.db)]
    end

    HTTPClient -->|REST /api/*| HTTP
    MCPClient -->|stdio JSON-RPC| MCP
    HTTP --> Service
    MCP --> Service
    Service --> Embed
    Service --> VecMath
    Service --> DB
```

**Module map**

| File | Responsibility |
|---|---|
| `src/config.ts` | Reads env vars into a typed app config (port, db path, embedding dim/model) |
| `src/db.ts` | Opens the SQLite file, ensures `memories` and `embeddings` tables exist |
| `src/embeddings/EmbeddingProvider.ts` | Embedding provider interface (pluggable) |
| `src/embeddings/LocalEmbeddingProvider.ts` | Deterministic, dependency-free hashing embedder |
| `src/embeddings/vectorMath.ts` | Cosine similarity and L2 normalization helpers |
| `src/services/MemoryService.ts` | Create/update/get/delete memories, embed + brute-force top-k search |
| `src/server.ts` | Fastify HTTP server (`/api/memories`, `/api/search`, `/health`) |
| `src/mcp/server.ts` | MCP server exposing `memory.add` / `memory.get` / `memory.search` as tools |

## Tech Stack

- **Runtime**: Node.js (ESM), TypeScript 5 (strict mode)
- **HTTP**: Fastify 4
- **Validation**: Zod
- **Storage**: SQLite via `better-sqlite3` (WAL mode)
- **MCP**: `@modelcontextprotocol/sdk` (`McpServer` + stdio transport)
- **Tooling**: `tsx` for dev/watch, `tsc` for production builds

## Setup

```bash
npm install
```

### Run the HTTP server (dev, with watch)

```bash
npm run dev        # http://localhost:8080
```

### Build and run for production

```bash
npm run build
npm start
```

### Run the MCP server (stdio)

```bash
npm run mcp
```

Point any MCP client at `npm run mcp` (or `node dist/mcp/server.js` after building) as a stdio command. Exposed tools:

- `memory.add` — `{ id?: string, text: string, metadata?: object }`
- `memory.get` — `{ id: string }`
- `memory.search` — `{ query: string, top_k?: number }`

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | HTTP server port |
| `MEMORY_DB_PATH` | `memory.db` | SQLite file path |
| `EMBED_DIM` | `384` | Embedding vector dimensionality |
| `EMBED_MODEL` | `deterministic-stub-384` | Label stored alongside each embedding |

## HTTP API

Base path: `/api`

- `POST /api/memories` — body `{ id?, text, metadata? }` → created/updated memory record
- `GET /api/memories/:id` — 404 if not found
- `DELETE /api/memories/:id` — `{ status: "ok" }`
- `POST /api/search` — body `{ query, top_k? }` → `{ query, hits: [{ id, score, text, metadata }] }`
- `GET /health` — `{ status: "ok" }`

```bash
curl -sS -X POST http://localhost:8080/api/memories \
  -H 'content-type: application/json' \
  -d '{"text":"I like green tea","metadata":{"source":"note"}}'

curl -sS -X POST http://localhost:8080/api/search \
  -H 'content-type: application/json' \
  -d '{"query":"favorite tea","top_k":5}'
```

## Limitations

Being upfront about scope, since this is a small, deliberately minimal project:

- The embedding provider is a **hashing-based stub**, not a trained model — it captures lexical/token overlap reasonably well but not deep semantic meaning the way a real sentence-transformer would. Swapping in a real local model (e.g. via `EmbeddingProvider`) is a natural next step and the interface is already designed for it.
- Search is **brute-force cosine similarity** over all stored vectors — fine for hundreds to low thousands of memories, not designed to scale to millions without an ANN index.
- No authentication/authorization layer — intended for local, single-user use (e.g. as a personal agent memory backend), not multi-tenant deployment.

## Project Status

Working local tool. Installed, built, and exercised end-to-end while preparing this repository: `npm install` → `npm run build` succeeds cleanly, the HTTP server was started and hit with real `curl` requests (create, search), and the MCP server was driven over stdio with `initialize` / `tools/list` JSON-RPC calls to confirm all three tools are registered and callable.

## License

MIT — see [LICENSE](./LICENSE). Copyright (c) 2026 Pravin Sail.
