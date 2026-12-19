# Decisions
- DEC-001: isolated Paper Orchestra container. Update: PyMuPDF AGPL confirmed from metadata. Add: disable plotting, redact logs, scoped keys. Legal review still needed.
- DEC-002: manuscript is a proposed framework; no results.
- DEC-003 (provisional): Cloud Run.
## Proposed, awaiting approval
- Auth + database: Supabase (Auth + Postgres/pgvector, RLS); files stay in R2. Pricing/limits not checked.
- LLM: users bring their own key at first.
## Accepted (user said "continue" to the proposal)
- DEC-004: Supabase Auth + Postgres; R2 for files. API verifies asymmetric JWTs; row-level security via app_user role and app.user_id.
- DEC-005: users supply their own LLM key at first (not implemented yet).
- DEC-006: web uses Tailwind only for now; shadcn/ui deferred until richer components are needed.
- DEC-007: uploads and downloads stream through the authorized API instead of signed R2 URLs (5 MB limit). Revisit for larger files.
- DEC-008 (user clarification): MediGuard's primary product is a CONSUMER medicine-check app (images, OCR, QR/barcode). The research tools (search, papers, experiments, manuscript) are secondary, for the paper. Assumed market: India (not yet confirmed by user).
- DEC-009: results are only "warning signs found", "no warning signs found" or "could not check", always with advice to ask a pharmacist. Never "genuine". Missing QR is not a warning: India requires codes only on notified top-300 brands.
