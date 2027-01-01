# Handover notes (edit by hand; the generator copies this into HANDOVER.md)

## Current phase
Phase 3 finished (AI helper: Ollama first, Claude second; code complete, never run with real models). Phase 4 finished (scan summary and copyable pharmacist text; not viewed in a browser). Phase 6 finished (safeguards). No planned phases left; photo repair (enhance.py) added, unmeasured on real packs. Next is real-world testing.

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
