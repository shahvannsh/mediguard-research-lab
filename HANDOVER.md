# MediGuard handover

Generated 2026-12-31 by tools/make_handover.py. To resume after a session ends: start a new session, attach the project (or this file), and paste the block below.


## Paste this to resume

```
You are continuing work on MediGuard, a web app that helps people notice warning signs on medicine packs (photo → batch, expiry, QR → compare with each other and with official regulator alert lists → plain-language result). Read the rest of this file first.
Current phase: Phase 3 finished (AI helper: Ollama first, Claude second; code complete, never run with real models). Phase 4 finished (scan summary and copyable pharmacist text; not viewed in a browser). Phase 6 finished (safeguards). No planned phases left; next is real-world testing.
Rules: never say a medicine is genuine, authentic, original, verified or safe; the AI helper may only add concern; do not reword safety text unless asked; never print or commit secrets; do not claim anything works unless you ran it, and say what you could not test.
Work in small steps, run the tests after each step (commands below), and keep PROGRESS.md and docs/HANDOVER_NOTES.md up to date. Before finishing, run `python tools/make_handover.py` and give the owner the new HANDOVER.md.
The owner uses Windows PowerShell and is not a developer: give exact commands, say which folder to run them in, and keep explanations short and plain.
```


## Notes from the owner and previous sessions

## Current phase
Phase 3 finished (AI helper: Ollama first, Claude second; code complete, never run with real models). Phase 4 finished (scan summary and copyable pharmacist text; not viewed in a browser). Phase 6 finished (safeguards). No planned phases left; next is real-world testing.

## The plan, in phases (set by the owner on 24 December 2026)
0. **Intake.** Merge the Antigravity front end onto the latest back end and verify it. DONE.
1. **Better reader.** More accurate batch and expiry reading, optional larger model. DONE (small model default, `OCR_MODEL=medium` untested here).
2. **Online and offline lookup.** Offline = local alert data only. Online = also ask allowlisted public sources, with caching and a timeout, falling back to offline. Show which mode was used. DONE (live CDSCO refresh and RxNorm never run against the real services; see docs/ONLINE_MODE.md).
3. **AI helper: Ollama first, Anthropic second.** Ollama is the default; Claude is used only if Ollama fails or its answer breaks the rules, and only if a key is set. Show which one answered. DONE (tested with stand-ins only; run eval_assist.py with real models).
4. **Better scan summary.** After every scan: what was read, what was compared, what matched, what could not be checked, which sources were used, how sure the reading was. Copyable text for a pharmacist. DONE (not viewed in a browser).
5. **Handover file.** This file and tools/make_handover.py. DONE (regenerate before ending any session).
6. **Safeguards and guardrails.** User-safety triage (emergency wording in answers), removing personal details before text goes to any AI, a repository test that blocks forbidden claim words, kill switches for AI and online lookups. DONE (English only; unlabelled names are not removed).

## Rules that must never be broken
- The app never says a medicine is genuine, authentic, original, verified or safe. It cannot know.
- The AI can only add concern, never lower a warning. Do not reword safety text unless the owner asks.
- Photos are never saved. Only text read from photos may go to an AI, and only after personal details are removed (done for recognisable details).
- Secrets live only in git-ignored files (`apps/api/.dev.vars`, `apps/web/.env.local`, `services/research-engine/.env`). Never print them.
- Do not claim something works unless it was run. Say what was not tested.

## Owner's machine (Windows, PowerShell)
Project in `C:\Users\itsva\Downloads\mediguard-research-lab`. Three windows: Python service (`services\research-engine`, `python -m uvicorn main:app --port 8000`), API (`apps\api`, `npx wrangler dev`), web (project root, `npm run dev -w apps/web`). Run `npm ci` after every new zip. Stop all windows before `npm ci` (Windows locks esbuild.exe). Do not commit: `.venv`, `.git - Copy`, `dataset1.csv`, `dataset2.csv`, `test.csv`.

## UI versions
Front end iteration 2 from Antigravity merged on 29 December 2026 (bottom navigation, code comparison, read-aloud, offline banner, installable app). Reviewed: no forbidden wording, API calls unchanged, mock code absent from production. Phase 2 added an "Offline check only" switch and a sources display to the scan screen.

## Open items needing the owner
- Run `python eval_assist.py` with your real Ollama model (and Claude key, if wanted) and have a pharmacist read the answers.
- The AI consent sentence says only "an AI service". Decide whether it should say text can go to Anthropic when Ollama fails (not changed).
- **SECRETS WERE EXPOSED.** A zip uploaded to a chat contained the real `apps/api/.dev.vars` (database URL with password, engine secret, OpenAlex key). Replace them: reset the Supabase database password, make a new ENGINE_SECRET (and set it in both places), create a new OpenAlex key. Never zip a folder that contains `.dev.vars`, `.env`, or `.env.local`.
- Try the live refresh once from India: `POST /alerts/refresh` (see docs/ONLINE_MODE.md).
- Real-pack scans with `eval_photos.py`; run `bench_ocr.py` with `OCR_MODEL=medium` to see if the bigger model helps.
- Pharmacist or regulator review of all result wording and the AI prompt.
- Replace the engine secret that was pasted into a chat. CDSCO bulk-data licence. Privacy policy and legal advice.
- Native-speaker review before filling the Hindi and Marathi dictionaries.

## Known issues
- Never tested for real: live camera, AI helper with a good model, MCP connection, account deletion, deployment.
- The English dictionary in the front end is the source of truth for wording: `apps/web/src/i18n/types.ts`.


## Layout

- `apps/web`: React front end (screens, shared components, i18n dictionaries, mock mode for development)
- `apps/api`: Cloudflare Worker (sign-in check, limits, per-user data, MCP server)
- `services/research-engine`: Python checker (photo reading, rules, alert lookup, AI helper)
- `db/migrations`: Supabase SQL, run in order
- `deploy/`, `docs/`: deployment plan, launch checklist, hardening, MCP, AI setup, verification record
- `tools/`: helper scripts (this generator, guide images)


## Commands

```
npm ci                                   # project root, after every new zip (stop all windows first on Windows)
npm run typecheck ; npm run lint -w apps/web ; npm test --workspaces ; npm run build
python -m pytest services/research-engine      # from the project root
python services/research-engine/eval_photos.py FOLDER [truth.csv]   # real-pack accuracy
python services/research-engine/bench_ocr.py   # reader comparison on drawn labels
python services/research-engine/eval_assist.py # does the AI model obey the rules?
```


## Settings (names only; values are secret and live in git-ignored files)

- `apps/api/.dev.vars`: SUPABASE_URL, DATABASE_URL, ENGINE_URL, ENGINE_SECRET, OPENALEX_API_KEY, CROSSREF_MAILTO, SUPABASE_SECRET_KEY, RESEARCH_TOOLS, ALLOWED_ORIGIN, PUBLIC_URL
- `apps/web/.env.local`: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_TURNSTILE_SITE_KEY, VITE_API_URL, VITE_RESEARCH_TOOLS
- `services/research-engine/.env`: ENGINE_SECRET, AI_MODEL, AI_BASE_URL, AI_TIMEOUT, ANTHROPIC_API_KEY, ANTHROPIC_MODEL, AI_PROVIDER, SCAN_CONCURRENCY, AI_CONCURRENCY, OCR_MODEL, OCR_MAX_PASSES, MEDIGUARD_MODE, LIVE_REFRESH_HOURS, MEDIGUARD_AI, MEDIGUARD_ONLINE_LOOKUP


## Database migrations

001_projects.sql, 002_app_role_membership.sql, 003_audit_log.sql, 004_files.sql, 005_papers.sql, 006_experiments.sql, 007_manuscripts.sql, 008_manuscript_version.sql, 009_quotas.sql, 010_usage.sql, 011_lock_data_api.sql


## Endpoints

API (Worker): ALL /mcp, DELETE /account, DELETE /projects/:id/experiments/:exp, DELETE /projects/:id/files/:file, DELETE /projects/:id/papers, GET /.well-known/oauth-protected-resource, GET /account/export, GET /dashboard, GET /data/search, GET /data/summary, GET /projects, GET /projects/:id/experiments, GET /projects/:id/files, GET /projects/:id/files/:file, GET /projects/:id/manuscript, GET /projects/:id/manuscript/export, GET /projects/:id/papers, GET /search, POST /assist, POST /projects, POST /projects/:id/experiments, POST /projects/:id/files, POST /projects/:id/files/:file/audit, POST /projects/:id/papers, POST /scan, PUT /projects/:id/manuscript

Checker (Python): GET /alerts/check, GET /alerts/search, GET /alerts/summary, POST /alerts/refresh, POST /assist, POST /audit, POST /scan


## Tests found

About 89 Python tests, 29 API tests, 24 web tests (counted from the files; run them for real results).


## Recent progress (last 30 lines of PROGRESS.md)

- [x] Hardening (partly): DB-enforced quotas (migration 009) and daily caps scan 30 / AI 20 / search 100 (migration 010), security headers, limited-DB-login recipe (tested locally), Turnstile widget (UNTESTED, needs keys). See docs/HARDENING.md for what is still open. Run migrations 009 and 010 in Supabase.
- [x] More datasets: WHO alert DRAFT (8 rows, all need review), fictional demo alerts (env flag only), handmade synthetic label set + generator. Reader got 9/9 synthetic cases right in a clean font: this proves the pipeline, NOT real-world accuracy. Alert messages now name the authority (CDSCO/WHO). Importer accepts who.int sources.
- [x] Scan screen: photo preview with rough quality hints (size, dark, glare, blur) and a "which photos work" guide. Hint thresholds are guesses, tested only on synthetic pixel arrays; screen not tried in a browser.
- [x] Branding: MediGuard shield+capsule logo (apps/web/public/favicon.svg, src/Logo.tsx), slim header (bordered banner removed), teal-to-green gradient theme in light and dark. Not viewed in a browser; contrast not formally checked.
- [x] Website: landing page (hero, how it works, mission and vision, can/cannot), signed-in dashboard (real usage counters + alert-data coverage), nav (Dashboard, Check, Research tools, About, Account), footer disclaimer. Typecheck/build pass; NOT viewed in a browser (none available here). Mission/vision are DRAFT wording for the owner to edit.
- [x] CDSCO bulk converter (import_cdsco_jsonl.py), tested on real third-party data; data not shipped (no license). who_alerts_REVIEW.csv is only an 8-row citation draft, not a dataset.
- [x] Real-pack finding: labels printed AFTER values defeated label-based reading. Added: batch/expiry from the code are confirmed against the printed text (4+ char batch), and the screen shows what the code itself says. Regression tests use invented values in the same layout.
- [x] Speed: models load at start-up; quick 1280 px read first, slower 2000 px read only if nothing was found; scan counting runs alongside the read; one fewer DB round trip per request; timing shown under "What the app read". Guide banner now has illustrated example photos (fictional pack, tools/make_guide_images.py). Measured here: about 2 s per scan on a synthetic phone-sized photo; the real laptop is untested.
- [x] Live scan (LiveScan.tsx, liveHints.ts): camera view, on-device QR reading (BarcodeDetector, else jsQR for QR only) and a small in-browser text reader (tesseract.js, English "best_int" model, self-hosted via scripts/copy-ocr-assets.mjs, about 7 MB once). Guidance only: when steady it captures a still that goes through the normal preview + server check. Pure logic tested; camera and reader NOT tried in a browser. Needs https or localhost.
- [x] AI explanation now returns short plain bullets ("What this means", "Problems found", "What to do"); long or jargon lines are dropped by code. Tested with a stub model only.
- NOTE: the sandbox working folder was reset once; the project was restored from the last zip and these two changes re-applied.
- [x] "Our data" page (Data.tsx; engine /alerts/summary and /alerts/search; API /data/*): sources with official links, counts by source/type/month, how it is used, limits, filterable table (25 per page, 1,000 rows max per search, no bulk download), each row links to its official source. Signed-in users only. Typecheck/build/tests pass; page not viewed in a browser. Showing the CDSCO bulk data publicly depends on that third-party dataset license (none found): check before launch.
- [x] Risk review (see the risk register doc): AI reassurance filter widened (7 of 11 test phrases had slipped through), scan concurrency cap (503 busy), research tools off by default for public builds (VITE_RESEARCH_TOOLS / RESEARCH_TOOLS), dashboard banners removed, doctor/pharmacist help panel (eSanjeevani link verified), AI-app tokens confined to /mcp.
- [x] MCP server (apps/api/src/mcp.ts, Consent.tsx, docs/MCP.md): two read-only tools, OAuth via Supabase OAuth 2.1 server. Tested with signed test tokens and JSON-RPC only; NOT tried with a real AI app or live Supabase OAuth.
- [x] Launch kit (deploy/): deployment plan, web security-header template (report-only CSP), privacy/terms outline, launch checklist, Dockerfile (untested), CI now runs npm audit and pip-audit. NOT deployed anywhere. Known gaps: CORS, Data API lockdown migration 011, no monitoring.
- [x] CORS allow-list (ALLOWED_ORIGIN; web uses VITE_API_URL), migration 011 (Data API lockdown, tested before/after on PostgreSQL with anon and authenticated roles), CI creates those roles and fails if they are missing. Run migration 011 in Supabase after 010.
- [x] AI helper can use a local/OpenAI-compatible model (AI_PROVIDER=openai_compatible, AI_MODEL; Ollama documented), concurrency cap with "busy", eval_assist.py to measure a model on 5 made-up scans, docs/LOCAL_AI.md. Tested with stand-ins only; NEVER run against a real local model here.
- [x] Final polish pass: README, settings templates, stale-plan banners, VERIFICATION.md, accessibility lint in CI, photo decoders limited to JPEG/PNG/WebP (Pillow advisory), git-ignore fix so example settings files are kept.
- [x] Real-use fixes (24 Dec): one OCR reader loaded at start-up (first scan was 24 s because a second reader loaded mid-scan); /scan reads the photo before calling the checker so an unreachable checker gives 502 not a crash; eval_assist.py explains why a model fails (SmolLM failed 5 of 5).
- [x] services/research-engine/.env (read by the Python service itself; .env.example added) and docs/AI_SETUP.md: step-by-step AI helper setup for Claude or a local model.
- [x] AI_PROVIDER accepts ollama/local/lmstudio/vllm as well as openai_compatible; unknown values and missing settings are explained in plain words (eval_assist.py, docs/AI_SETUP.md).
- [x] docs/ANTIGRAVITY_FRONTEND_PROMPT.md: prompt for Google Antigravity (plan first, mock mode, contracts, safety wording locked, verification list). Written from the real code; the agent has not been run.
- [x] PHASE 0 (24 Dec): merged the Antigravity front end (apps/web) onto the latest back end. Checked: typecheck, lint, 25 API + 17 web tests, build, no mock code in dist, no forbidden claim words, all API calls via apiUrl, initial JS 82 kB gzip. Hindi/Marathi dictionaries are empty scaffolds (correct). User copy had an OLD back end, a stray ".git - Copy" folder and dataset1/2.csv, test.csv: do not commit.
- [x] PHASE 1 (28 Dec): new reader (ocr.py): one engine, optional OCR_MODEL (tiny/small/medium, falls back to small), original then enhanced then inverted then large passes, per-field voting, tie gives nothing, stops early on a QR-confirmed batch, reports model, passes and confidence. Harsh drawn-label benchmark (bench_ocr.py, 52 photos): batch 41 to 48, expiry 40 to 48, zero wrong values, same speed. Look-alike characters (O/0 etc.) between code and photo now ask for a visual check instead of warning. MEDIUM MODEL NOT MEASURED (download blocked here). Real packs still needed.
- [x] PHASE 5 (done early): HANDOVER.md generated by tools/make_handover.py from the repo plus docs/HANDOVER_NOTES.md; test checks it holds no secrets. Regenerate before ending every session.
- [x] UI iteration 2 merged (apps/web only; 25 web tests, initial JS 85 kB gzip, no mock code in dist, no claim words).
- [x] PHASE 2 (29 Dec): online/offline lookup. lookup.py (allow-listed https, cache, stale fallback, 2 s politeness, background CDSCO refresh of last 3 months matched locally, RxNorm name lookup, describe()), medicine.py (name and strength finder, safe_query), /scan?mode=auto|offline, /alerts/refresh, summary shows live status. Web: Offline switch, badge, sources list. Tests: offline makes no network call; identification never changes a verdict; failures fall back. NOT run against the live CDSCO or RxNorm services (blocked here). 98 Python + 26 API + 25 web tests.
- [x] PHASE 3 (30 Dec): AI helper tries Ollama, then Claude (only with a key) if Ollama fails or breaks a rule; same rules for both; screen shows which answered; offline checks never use Claude; API wait raised 60 s to 130 s (Claude limit 30 s, no retries); eval_assist.py measures each model separately. 111 Python + 26 API (3 skipped) + 25 web tests, typecheck, lint, build pass; fallback checked over HTTP with a fake server. NOT run with real Ollama or Claude; scan screen not viewed in a browser.
- [x] PHASE 4 (31 Dec): after a scan, a "Summary for a pharmacist" box shows what was read (with reading score), compared, found, not checked, sources, AI concern and advice; Copy and Share use it; no photo or raw photo text in it. New file apps/web/src/summary.ts. 29 web tests, typecheck, lint, build pass. NOT viewed in a browser or tried on a phone.
- [x] PHASE 6 (31 Dec): safeguards.py: emergency wording in answers adds the existing urgent advice even with no AI; recognisable personal details removed before any AI (not unlabelled names); test blocks claim words in user text; MEDIGUARD_AI=off and MEDIGUARD_ONLINE_LOOKUP=off. 119 Python, 26 API (3 skipped), 29 web tests, typecheck, lint, build pass. English only. NOT tried in a browser or with real models.


## What has been verified

**Automated tests** (run these yourself, commands in README.md): about 67 checker tests, 27 API tests (3 need a PostgreSQL database), 8 web tests, type check, production build, accessibility lint (0 warnings), `npm audit` clean, `pip-audit` with one documented exception (Pillow ImageMath, not used by the code).

**Tried by hand by the project owner on a real machine:** sign-up and sign-in, creating a project, file upload and dataset preview, literature search, saving a paper, experiments, manuscript editing, one scan of a real pack, running all three programs on Windows.

| Area | Evidence | Status |
|---|---|---|
| Private data per user (row-level security) | Automated tests on PostgreSQL with two users and a limited login | Tested locally. **Not yet tested on the live Supabase project** |
| Data API lockdown (migration 011) | Tested on PostgreSQL with Supabase-style roles, before and after | Tested locally |
| Rules (expiry, code vs printed text, alert match, "never genuine") | Unit tests plus a handmade set of 9 fictional labels, all correct | Tested on **made-up** labels only |
| Reading real packs | One real pack by hand. It exposed a layout the reader missed, now fixed | **Needs 5 to 8 more real packs** (`eval_photos.py`) |
| Speed (owner's laptop, real pack) | First scan 24 s because a second reader loaded mid-scan (fixed); later scans about 6 s; dashboard 1.2 to 2.8 s (database distance) | **Re-measure after the fix** |
| Speed (here) | About 2 s per scan on a synthetic photo here | **Not measured on the owner's laptop** |
| AI helper with a tiny local model (SmolLM) | 0 of 5 passed the rules, as the safety net intended | Tried for real; model unusable |
| AI helper order (Ollama, then Claude) | Unit tests, and the real service over HTTP against a fake server standing in for both | **Never run against real Ollama or real Claude** |
| AI helper rules (short bullets, no reassurance, escalate-only) | Tests with stand-in models | **Never run with a real model** (`eval_assist.py` is ready) |
| Live camera and small text reader | Logic tests; reader tested in Node on a synthetic image | **Camera never tried in a browser** |
| Photo preview, hints, guide pictures, landing page, dashboard, data page, help panel | Build and type check | **Not viewed in a browser by the developer**; owner saw the dashboard once |
| MCP server and approval page | Tests with locally signed tokens; the Worker starts and answers the discovery request | **Not tried with a real AI app or live Supabase sign-in** |
| Account export and deletion | Tests with stand-ins | **Deletion never run against Supabase** |
| Turnstile, CSP headers, container image, deployment | Written | **Untested** |
| Alert data | June 2025 cross-check: 56 of 58 PDF-derived batches found in the structured data | Real data loaded only on the owner's machine; licence unresolved |
| Wording of every result message | Written by the developer | **Not reviewed by a pharmacist or regulator** |

See the risk register for what could go wrong and `deploy/LAUNCH_CHECKLIST.md` for what must be done before public use.


## Decisions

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
- 28 Dec: Phase 1 done. Decision DEC-010: the reader votes between passes and never guesses on a tie; OCR_MODEL defaults to small because medium could not be measured.
- 29 Dec: DEC-011 online info is advisory: live CDSCO matches warn like saved ones; RxNorm names never change a verdict. Offline is chosen by the user or forced by the server.
- 30 Dec: DEC-012 AI order is Ollama then Claude. Offline (user switch or server) never sends text to another computer. AI_PROVIDER=anthropic still means Claude only.
