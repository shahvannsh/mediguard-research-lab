# MediGuard

A web app that helps people notice warning signs on medicine packs. The user photographs a pack. MediGuard reads the batch number, expiry date and QR code, compares them with each other and with official alert lists (CDSCO, WHO), and shows what it found and what it could not check. An optional AI helper explains the result in plain bullets.

**It can never say a medicine is genuine or safe.** Photos cannot prove that. Read `docs/RESEARCH_INTEGRITY.md` and the risk register before changing any wording.

## Status
Built and tested with automatic tests, but **not yet tested on enough real packs, with a live AI key, or deployed**. Read `docs/VERIFICATION.md` (what was checked and how) and `PROGRESS.md` and `deploy/LAUNCH_CHECKLIST.md` before any public use.

## How it fits together
| Part | Folder | Does |
|---|---|---|
| Web app | `apps/web` | React screens: landing, dashboard, live camera, photo check, data page, account |
| API | `apps/api` | Cloudflare Worker: sign-in check, limits, per-user data, MCP server |
| Checker | `services/research-engine` | Python: reads photos (QR and text), applies the rules, alert lookup, AI helper |
| Database | `db/migrations` | Supabase Postgres, row-level security, run files 001 to 011 in order |

## Run it on your computer (needs Node 22+, Python 3.12+)
1. Database: create a Supabase project and run every file in `db/migrations`, one at a time, in order.
2. Settings: copy `apps/web/.env.example` to `apps/web/.env.local` and `apps/api/.dev.vars.example` to `apps/api/.dev.vars`, then fill them in.
3. Install: `npm ci` in the project root. Then in `services/research-engine`: `python -m pip install -r requirements.txt`.
4. Start three windows (PowerShell shown):
```
# window 1: services\research-engine
$env:ENGINE_SECRET="same value as in .dev.vars"
python -m uvicorn main:app --port 8000
# window 2: apps\api
npx wrangler dev
# window 3: project root
npm run dev -w apps/web
```
5. Open http://localhost:5173.

Optional: copy `services/research-engine/.env.example` to `.env` to keep the Python service's settings in one file (then `ENGINE_SECRET` need not be typed each time). Load alert data (`services/research-engine/data/README.md`). Turn on the AI helper: `docs/AI_SETUP.md`.

## Tests
```
npm run typecheck ; npm test --workspaces ; npm run build     # web and API
python -m pytest services/research-engine                      # checker (from the project root)
```
PostgreSQL tests run when `TEST_DATABASE_URL` points to an empty disposable database (see `apps/api/test/postgres.test.ts`).

## Settings
Every setting is listed with comments in `apps/web/.env.example` and `apps/api/.dev.vars.example`. Python service: `ENGINE_SECRET` (required), `AI_MODEL` (Ollama, tried first) and/or `ANTHROPIC_API_KEY` (Claude, backup) for the AI helper, `SCAN_CONCURRENCY`, `AI_CONCURRENCY`, `MEDIGUARD_DEMO_ALERTS` (fictional test alerts only).

## Where to read next
`PROGRESS.md` status and what is untested · `DECISIONS.md` choices · `deploy/` deployment, privacy outline, launch checklist · `docs/HARDENING.md`, `docs/MCP.md`, `docs/LOCAL_AI.md`, `docs/OCR.md` (the photo reader) · `HANDOVER.md` (resume a session: regenerate with `python tools/make_handover.py`) · `HANDOFF.md`, `CLAUDE.md`, `README_FIRST.md` and the older plan files in `docs/` are the original research-platform brief, kept for history.

## Licences and data
Third-party licences have not all been confirmed (see risk P10). The CDSCO bulk data is a third-party copy with no licence file and is not included in this repository.
