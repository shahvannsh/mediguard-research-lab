> **Superseded.** This is the original plan for a research platform. MediGuard is now a medicine-checking app. For what exists today, read README.md, DECISIONS.md, PROGRESS.md and the deploy/ folder.

# Implementation Plan and Acceptance Criteria

## Phase 0 — Discovery
- Inventory repository and supplied assets.
- Inspect workbook sheets and manuscript text.
- Audit data quality, label leakage, and image availability.
- Inspect Paper Orchestra license and runtime.
- Produce architecture, threat model, risk register, and decisions log.

**Exit criteria:** findings are evidence-based; unknowns are explicitly listed; no fabricated dataset or manuscript facts.

## Phase 1 — Foundation
- Monorepo layout and local developer setup.
- Typed frontend and API.
- Database schema/migrations.
- Authentication and session strategy.
- CI, lint, formatting, and baseline tests.

**Exit criteria:** fresh clone can run locally using documented steps; CI passes; secrets are not required in source.

## Phase 2 — Core workspace
- Dashboard, projects, private file upload, permissions.
- Account isolation and audit events.

**Exit criteria:** automated tests prove user A cannot read or modify user B's projects/files.

## Phase 3 — Literature
- Provider adapters, search aggregation, deduplication, metadata normalization, citation export.

**Exit criteria:** provider outages and rate limits are handled; provenance is retained; citations are verifiable.

## Phase 4 — Dataset and experiments
- Preview, schema inference, missing/duplicate analysis, class balance, preprocessing lineage.
- Experiment records and metrics.

**Exit criteria:** originals remain immutable; transformations are reproducible; no metrics are invented.

## Phase 5 — Manuscript
- Structured editing, citation insertion, validation checks, export templates.

**Exit criteria:** export is labelled for the selected journal/template version; author instructions are checked rather than assumed.

## Phase 6 — Quality and security
- Unit, integration, end-to-end, authorization, tenant-isolation, upload, accessibility, and performance tests.

**Exit criteria:** no known critical/high security issue remains unresolved without documented acceptance.

## Phase 7 — Deployment
- Environments, secrets, database, R2, queues, research engine, CI/CD, monitoring, backups, rollback.

**Exit criteria:** deployment is verified with health checks and documented operational runbooks.
