"""Matches a scanned batch against CDSCO alert lists loaded from data/alerts.jsonl.

Each line: {"product","batch","manufacturer","kind":"spurious"|"nsq","month":"YYYY-MM","source":"<official URL>"}.
Only add records copied from official CDSCO lists, with the source URL. A match needs the batch AND a product word
found in the photo's text, because batch numbers repeat across products. No fuzzy matching: a false alarm is costly.
"""
import json, pathlib, re

GENERIC = {"TABLETS", "TABLET", "CAPSULES", "INJECTION", "SYRUP", "SUSPENSION", "ORAL", "SOLUTION", "FOR", "AND", "WITH", "GEL", "CREAM"}
PATH = pathlib.Path(__file__).parent / "data" / "alerts.jsonl"

def load(path=PATH):
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]

def _norm(s): return re.sub(r"[^A-Z0-9]", "", (s or "").upper())

def _words(product):
    return {w for w in re.findall(r"[A-Z]{4,}", product.upper()) if w not in GENERIC}

def check(records, batch, ocr_text):
    """Returns (findings, hit)."""
    if not records:
        return [{"level": "info", "text": "No CDSCO alert list is loaded in this app yet, so the batch was not checked against official alerts."}], False
    latest = max(r["month"] for r in records)
    text = ocr_text.upper()
    hits = [r for r in records if batch and _norm(r["batch"]) == _norm(batch) and any(w in text for w in _words(r["product"]))]
    if not hits:
        return [{"level": "info", "text": f"No match in the CDSCO alert lists loaded (up to {latest}). These lists cover only sampled batches, so no match does not mean the medicine is safe."}], False
    out = []
    for r in hits:
        what = ("declared spurious (counterfeit)" if r["kind"] == "spurious"
                else "reported Not of Standard Quality (it failed lab tests; this is not necessarily counterfeit)")
        out.append({"level": "warning", "text": f"This batch matches a CDSCO alert for {r['product']} ({r['month']}): {what}. Confirm the batch and product by eye, and see {r['source']}. Do not use it until a pharmacist has checked."})
    return out, True
