> **Superseded.** This is the original plan for a research platform. MediGuard is now a medicine-checking app. For what exists today, read README.md, DECISIONS.md, PROGRESS.md and the deploy/ folder.

# Architecture — MediGuard Research Lab

## Target system context

```mermaid
flowchart TD
  U[Researcher browser] --> FE[React + TypeScript frontend]
  FE --> EDGE[Cloudflare Worker / Hono API]
  EDGE --> AUTH[Managed authentication]
  EDGE --> DB[(Managed PostgreSQL)]
  EDGE --> R2[(Private Cloudflare R2)]
  EDGE --> Q[Queues / Workflows]
  Q --> PY[Python FastAPI research engine]
  PY --> DB
  PY --> R2
  EDGE --> LIT[Academic provider adapters]
  LIT --> OA[OpenAlex]
  LIT --> CR[Crossref]
  LIT --> SS[Semantic Scholar]
  LIT --> PM[PubMed / Europe PMC]
```

## Boundaries
- Browser: presentation only; no provider secrets or privileged credentials.
- Edge API: authentication enforcement, authorization, tenant scoping, validation, rate limiting, orchestration.
- PostgreSQL: users/tenants, projects, metadata, citations, experiments, audit events, and optional vector data.
- R2: private source documents, datasets, exports, and generated artifacts.
- Queue/workflow: long-running ingestion, parsing, embedding, and experiment tasks.
- Python engine: CPU/memory-intensive document and dataset processing; independently deployed.

## Data isolation
Every tenant-owned record must be scoped to an authenticated tenant/user and checked server-side. Never trust tenant IDs supplied by the browser. Use database constraints and, where appropriate, PostgreSQL row-level security as defence in depth.

## Integration principles
Provider APIs must be wrapped by adapters with timeouts, retries with backoff, rate limits, normalized metadata, source provenance, and clear partial-failure reporting. Do not make the application unavailable because one literature provider is down.

## Architecture decisions still required
Claude must evaluate authentication vendor, PostgreSQL host, Python container host, queue/workflow boundaries, vector search necessity, and exact Paper Orchestra integration after repository and license inspection. Record decisions in `DECISIONS.md`.
