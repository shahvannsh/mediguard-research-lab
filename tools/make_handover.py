#!/usr/bin/env python3
"""Regenerates HANDOVER.md from the repository itself so it cannot go stale.
Run from anywhere:  python tools/make_handover.py
It reads only the NAMES of settings (from the .example files), never any secret value."""
import datetime, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parents[1]
read = lambda p: (ROOT / p).read_text(encoding="utf-8") if (ROOT / p).is_file() else ""

def names(path):
    return [m.group(1) for m in re.finditer(r"^#?\s*([A-Z][A-Z0-9_]{2,})\s*=", read(path), re.M)]

def endpoints():
    api = sorted({f"{m.group(1).upper()} {m.group(2)}" for f in (ROOT / "apps/api/src").glob("*.ts")
                  for m in re.finditer(r"app\.(get|post|put|delete|all)\(\s*\"(/[^\"]*)\"", f.read_text(encoding="utf-8"))})
    eng = sorted({f"{m.group(1).upper()} {m.group(2)}" for m in re.finditer(r"@app\.(get|post)\(\"(/[^\"]*)\"", read("services/research-engine/main.py"))})
    return api, eng

def count_tests():
    py = sum(len(re.findall(r"^def test_", f.read_text(encoding="utf-8"), re.M)) for f in (ROOT / "services/research-engine/tests").glob("test_*.py"))
    ts = lambda base: sum(len(re.findall(r"^\s*test(?:\.\w+)?\(", f.read_text(encoding="utf-8"), re.M)) for f in (ROOT / base).rglob("*.test.ts") if "node_modules" not in f.parts)
    return py, ts("apps/api"), ts("apps/web")

def section(title, body): return f"\n## {title}\n\n{body.strip()}\n"

def build():
    notes = read("docs/HANDOVER_NOTES.md")
    phase = (re.search(r"## Current phase\n(.+)", notes) or [None, "see notes"])[1].strip()
    api, eng = endpoints(); py, tsa, tsw = count_tests()
    migrations = sorted(p.name for p in (ROOT / "db/migrations").glob("*.sql"))
    prog = "\n".join(read("PROGRESS.md").strip().splitlines()[-30:])
    resume = f"""You are continuing work on MediGuard, a web app that helps people notice warning signs on medicine packs (photo → batch, expiry, QR → compare with each other and with official regulator alert lists → plain-language result). Read the rest of this file first.
Current phase: {phase}
Rules: never say a medicine is genuine, authentic, original, verified or safe; the AI helper may only add concern; do not reword safety text unless asked; never print or commit secrets; do not claim anything works unless you ran it, and say what you could not test.
Work in small steps, run the tests after each step (commands below), and keep PROGRESS.md and docs/HANDOVER_NOTES.md up to date. Before finishing, run `python tools/make_handover.py` and give the owner the new HANDOVER.md.
The owner uses Windows PowerShell and is not a developer: give exact commands, say which folder to run them in, and keep explanations short and plain."""
    out = [f"# MediGuard handover\n\nGenerated {datetime.date.today().isoformat()} by tools/make_handover.py. To resume after a session ends: start a new session, attach the project (or this file), and paste the block below.\n",
           section("Paste this to resume", "```\n" + resume + "\n```"),
           section("Notes from the owner and previous sessions", notes.split("\n", 1)[1] if notes else "(none)"),
           section("Layout", """- `apps/web`: React front end (screens, shared components, i18n dictionaries, mock mode for development)
- `apps/api`: Cloudflare Worker (sign-in check, limits, per-user data, MCP server)
- `services/research-engine`: Python checker (photo reading, rules, alert lookup, AI helper)
- `db/migrations`: Supabase SQL, run in order
- `deploy/`, `docs/`: deployment plan, launch checklist, hardening, MCP, AI setup, verification record
- `tools/`: helper scripts (this generator, guide images)"""),
           section("Commands", """```
npm ci                                   # project root, after every new zip (stop all windows first on Windows)
npm run typecheck ; npm run lint -w apps/web ; npm test --workspaces ; npm run build
python -m pytest services/research-engine      # from the project root
python services/research-engine/eval_photos.py FOLDER [truth.csv]   # real-pack accuracy
python services/research-engine/bench_ocr.py   # reader comparison on drawn labels
python services/research-engine/eval_assist.py # does the AI model obey the rules?
```"""),
           section("Settings (names only; values are secret and live in git-ignored files)",
                   f"- `apps/api/.dev.vars`: {', '.join(names('apps/api/.dev.vars.example'))}\n- `apps/web/.env.local`: {', '.join(names('apps/web/.env.example'))}\n- `services/research-engine/.env`: {', '.join(names('services/research-engine/.env.example'))}"),
           section("Database migrations", ", ".join(migrations)),
           section("Endpoints", "API (Worker): " + ", ".join(api) + "\n\nChecker (Python): " + ", ".join(eng)),
           section("Tests found", f"About {py} Python tests, {tsa} API tests, {tsw} web tests (counted from the files; run them for real results)."),
           section("Recent progress (last 30 lines of PROGRESS.md)", prog),
           section("What has been verified", read("docs/VERIFICATION.md").split("\n", 1)[1] if read("docs/VERIFICATION.md") else "(missing)"),
           section("Decisions", read("DECISIONS.md").split("\n", 1)[1] if read("DECISIONS.md") else "(missing)")]
    return "\n".join(out)

if __name__ == "__main__":
    (ROOT / "HANDOVER.md").write_text(build(), encoding="utf-8")
    print("wrote", ROOT / "HANDOVER.md")
