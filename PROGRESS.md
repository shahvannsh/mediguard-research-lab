# Progress
- [x] Phase 0 (see docs/PHASE0.md; open: reference verification)
- [x] Phase 1 Step A: .gitignore, dataset audit module + tests (CLI only; no API or UI)
- [ ] Phase 1 Step B (partial): API auth check, projects routes, RLS migration, isolation tests (PGlite), CI file (never run on GitHub)
  - added: Postgres adapter (tested on local PostgreSQL 16), Worker entry (dry-run bundle only)
  - missing: Supabase setup and live test, quotas, auth-endpoint limits (Supabase settings)
  - added: per-user API rate limit (60/min, tested with a stub), audit log of project create/delete (run migration 003)
  - added: private CSV/XLSX file API (migration 004); no web UI yet; per-project cap is not race-safe; no per-user storage quota or malware scan
- [ ] Account: JSON export (no file contents) and deletion (needs SUPABASE_SECRET_KEY; not tested live; audit log keeps user IDs; old tokens work until expiry; no re-authentication step)
- [ ] Phase 3 (started): OpenAlex + Crossref search, DOI merge, BibTeX copy; fixtures only, never run against live APIs; saved papers per project (migration 005, DOI re-verified server-side); no comparison, Semantic Scholar, PubMed, Europe PMC. Optional secrets OPENALEX_API_KEY, CROSSREF_MAILTO
- [ ] Phase 4 (partial): experiment records (migration 006), self-reported, one metric per entry in the UI; the platform does not run experiments
- [ ] Phase 5 (partial): manuscript sections, [@DOI] citations from saved papers, Markdown export (migration 007); autosave with stale-write rejection (migration 008); no version history, DOCX/PDF/LaTeX or Springer template, AI drafting
  - added: FastAPI audit service, API proxy, upload/preview/leakage UI (UI not exercised in a browser; engine not containerized or deployed)
  - engine run: cd services/research-engine; ENGINE_SECRET=... uvicorn main:app --port 8000; add ENGINE_URL=http://localhost:8000 and ENGINE_SECRET to apps/api/.dev.vars
  - adapter test needs TEST_DATABASE_URL pointing to an empty disposable database
- [ ] Web app: sign-up, sign-in, reset, projects, light/dark (type check and build only; NOT exercised in a browser; no automated UI tests; no sidebar yet)
  - setup: apps/web/.env.local from .env.example; apps/api/.dev.vars with SUPABASE_URL, DATABASE_URL; run `npx wrangler dev` in apps/api and `npm run dev -w apps/web`
  - Run: npm ci; npm run typecheck; npm test
- [ ] Phases 2-7
Run: pip install -r services/research-engine/requirements.txt; pytest services/research-engine
