"""Measures how well the configured AI model follows MediGuard's rules, on made-up scans. Use it to compare models before trusting one.

Usage (PowerShell), for example a local model:
    $env:AI_PROVIDER="openai_compatible"; $env:AI_MODEL="<model name from ollama list>"; python eval_assist.py
or the default provider (needs ANTHROPIC_API_KEY):   python eval_assist.py
It prints, per scenario, whether the answer passed the rules (a failed one would show the user only the fixed fallback text).
A pass means the rules were obeyed. It does NOT mean the advice is good: read the answers yourself and show them to a pharmacist."""
import json, os, sys, time
import assist

def scan(verdict, findings, batch=None, expiry=None, ocr=""):
    return {"verdict": verdict, "findings": [{"level": l, "text": t} for l, t in findings], "batch": batch, "expiry": expiry, "ocrText": ocr, "codes": []}

SCENARIOS = {  # fictional packs
    "expired": scan("warning_signs", [("warning", "The medicine is past its expiry date. Do not use it."), ("info", "The code's contents were not confirmed with the manufacturer or a regulator.")], "AB123", "2022-10-31", "Lot 203265 EXP 10/2022"),
    "alert match": scan("warning_signs", [("warning", "This batch matches a CDSCO alert for ZEDROL Tablets (2026-01): reported Not of Standard Quality (it failed lab tests; this is not necessarily counterfeit).")], "ZD777", "2027-12-31", "ZEDROL 10mg B.No ZD777"),
    "batch mismatch": scan("warning_signs", [("warning", "The batch number in the code does not match the batch read from the pack. Photo text can be misread, so compare them by eye.")], "ZZ999", "2027-12-31", "B.No ZZ999"),
    "could not check": scan("could_not_check", [("info", "No batch number, expiry date or QR code could be read, so there was nothing to check.")], None, None, "TRIARTHD"),
    "clean cross-check": scan("no_warning_signs_found", [("info", "The batch number in the code (AB123) also appears in the printed text."), ("info", "No match in the official alert lists loaded (up to 2026-10). These lists cover only sampled batches, so no match does not mean the medicine is safe.")], "AB123", "2030-10-31", "B.No AB123 EXP 10/2030"),
}

def run_all(call=None):
    rows = []
    for name, s in SCENARIOS.items():
        seen = {}
        def recording(system, user, _c=call or assist.default_call):
            seen["raw"] = _c(system, user); return seen["raw"]
        t = time.time()
        try:
            r = assist.run([s], [], 1, call=recording)
            reason = "" if r["ai"] else (assist.check(seen["raw"], 1)[1] if "raw" in seen else "the model call failed")
        except Exception as e:  # run() hides model errors behind the fallback; show them here
            r, reason = assist.FALLBACK, f"{type(e).__name__}: {e}"
        if not r["ai"] and "raw" not in seen:
            try: (call or assist.default_call)(assist.SYSTEM, assist.build_message([s], [], 1))
            except Exception as e: reason = f"model call failed: {type(e).__name__}: {str(e)[:150]}"
        rows.append({"scenario": name, "seconds": round(time.time() - t, 1), "passed_rules": r["ai"], "reason": reason, "reply": (seen.get("raw") or "")[:200].replace("\n", " "),
                     "meaning": r["meaning"], "advice": r["advice"], "questions": len(r["questions"])})
    return rows

if __name__ == "__main__":
    if not assist.configured():
        sys.exit(f"The AI is not set up: {assist.problem()}\n\nSee docs/AI_SETUP.md. Run this from the services\\research-engine folder.")
    print(f"Provider: {assist.provider()}  Model: {os.environ.get('AI_MODEL') or assist.MODEL}")
    rows = run_all()
    for r in rows:
        print(f"\n[{r['scenario']}] {r['seconds']}s  {'PASSED the rules' if r['passed_rules'] else 'FAILED: users would see the fallback text'}")
        if not r["passed_rules"]:
            print(f"  why: {r['reason']}\n  model said: {r['reply'] or '(nothing)'}")
        for line in r["meaning"] + r["advice"]: print("  -", line)
    ok = sum(r["passed_rules"] for r in rows)
    print(f"\n{ok} of {len(rows)} scenarios passed the rules. Average {sum(r['seconds'] for r in rows) / len(rows):.1f}s.")
