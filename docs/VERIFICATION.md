# What has been verified, and how (as of 23 December 2026)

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
