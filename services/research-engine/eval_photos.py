"""Runs a folder of pack photos through the scanner and compares with what you say is printed.

Usage: python eval_photos.py photos_folder [truth.csv]
truth.csv columns: file,batch,expiry,has_qr   (expiry as YYYY-MM-DD, or YYYY-MM for month/year; leave blank if unreadable)
Photos stay on your computer. Output: eval_results.csv. Share the table, not the photos.
"""
import csv, pathlib, sys
from datetime import date
from main import _read_image, build_response
from extract import extract
from scan import assess, norm

def expiry_matches(read, truth):
    if not truth: return ""
    if not read: return "missed"
    return "ok" if read.isoformat().startswith(truth[:7]) else "WRONG"

def run(folder, truth_path=None):
    truth = {r["file"]: r for r in csv.DictReader(open(truth_path, encoding="utf-8-sig"))} if truth_path else {}
    rows = []
    for p in sorted(pathlib.Path(folder).iterdir()):
        if p.suffix.lower() not in (".jpg", ".jpeg", ".png", ".webp"):
            continue
        try:
            codes, text, size = _read_image(p.read_bytes())
        except Exception as e:
            rows.append({"file": p.name, "problem": f"could not read: {e}"}); continue
        full = build_response(codes, text, size)  # the same code path as the live /scan route
        f = {"batch": full["read"]["batch"], "expiry": date.fromisoformat(full["read"]["expiry"]) if full["read"]["expiry"] else None}
        res = full["result"]
        t = truth.get(p.name, {})
        tb = t.get("batch", "")
        rows.append({"file": p.name, "size": f"{size[0]}x{size[1]}", "read_batch": f["batch"] or "", "true_batch": tb,
                     "batch_result": ("" if not tb else "missed" if not f["batch"] else "ok" if norm(tb) == norm(f["batch"]) else "WRONG"),
                     "read_expiry": f["expiry"] or "", "true_expiry": t.get("expiry", ""), "expiry_result": expiry_matches(f["expiry"], t.get("expiry", "")),
                     "code_found": bool(codes), "has_qr": t.get("has_qr", ""), "verdict": res["verdict"], "expected_verdict": t.get("expected_verdict", ""),
                     "verdict_result": ("" if not t.get("expected_verdict") else "ok" if t["expected_verdict"] == res["verdict"] else "WRONG")})
    return rows

if __name__ == "__main__":
    rows = run(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
    cols = sorted({k for r in rows for k in r}, key=lambda k: ["file","size","read_batch","true_batch","batch_result","read_expiry","true_expiry","expiry_result","code_found","has_qr","verdict","expected_verdict","verdict_result","problem"].index(k))
    with open("eval_results.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(rows)
    for r in rows: print({k: v for k, v in r.items() if v != ""})
    print(f"\n{len(rows)} photos -> eval_results.csv")
