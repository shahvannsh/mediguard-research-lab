"""Matches a scanned batch against CDSCO alert lists loaded from data/alerts.jsonl.

Each line: {"product","batch","manufacturer","kind":"spurious"|"nsq","month":"YYYY-MM","source":"<official URL>"}.
Only add records copied from official CDSCO lists, with the source URL. A match needs the batch AND a product word
found in the photo's text, because batch numbers repeat across products. No fuzzy matching: a false alarm is costly.
"""
import json, os, pathlib, re

GENERIC = {"TABLETS", "TABLET", "CAPSULES", "INJECTION", "SYRUP", "SUSPENSION", "ORAL", "SOLUTION", "FOR", "AND", "WITH", "GEL", "CREAM"}
PATH = pathlib.Path(__file__).parent / "data" / "alerts.jsonl"

DEMO_PATH = pathlib.Path(__file__).parent / "data" / "demo_alerts.jsonl"

def load(path=None):
    path = path or PATH
    """Real alert records. Fictional demo records are added ONLY when MEDIGUARD_DEMO_ALERTS=1 (for testing the warning screen)."""
    recs = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()] if path.exists() else []
    if os.environ.get("MEDIGUARD_DEMO_ALERTS") == "1" and DEMO_PATH.exists():
        recs += [{**json.loads(line), "authority": "DEMO"} for line in DEMO_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    return recs

def _norm(s): return re.sub(r"[^A-Z0-9]", "", (s or "").upper())

def _words(product):
    return {w for w in re.findall(r"[A-Z]{4,}", product.upper()) if w not in GENERIC}

def check(records, batch, ocr_text):
    """Returns (findings, hit)."""
    if not records:
        return [{"level": "info", "text": "No official alert list is loaded in this app yet, so the batch was not checked against official alerts."}], False
    latest = max(r["month"] for r in records)
    text = ocr_text.upper()
    hits = [r for r in records if batch and _norm(r["batch"]) == _norm(batch) and any(w in text for w in _words(r["product"]))]
    if not hits:
        return [{"level": "info", "text": f"No match in the official alert lists loaded (up to {latest}). These lists cover only sampled batches, so no match does not mean the medicine is safe."}], False
    out = []
    for r in hits:
        who = r.get("authority", "CDSCO")
        what = ("reported as falsified or spurious: fake versions of this batch have been found. Genuine packs can carry the same batch number, so compare the expiry date and packaging with the alert"
                if r["kind"] == "spurious"
                else "reported Not of Standard Quality or substandard (it failed lab tests; this is not necessarily counterfeit)")
        demo = "DEMONSTRATION DATA, not a real alert. " if who == "DEMO" else ""
        out.append({"level": "warning", "text": f"{demo}This batch matches a {who} alert for {r['product']} ({r['month']}): {what}. Confirm the batch and product by eye, and see {r['source']}. Entries were copied from the official list by software and may contain errors. Do not use it until a pharmacist has checked."})
    return out, True
