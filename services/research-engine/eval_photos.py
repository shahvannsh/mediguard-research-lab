"""Runs a folder of pack photos through the scanner and compares with what you say is printed.

Usage: python eval_photos.py photos_folder [truth.csv]
truth.csv columns: file,batch,expiry,has_qr   (expiry as YYYY-MM-DD, or YYYY-MM for month/year; leave blank if unreadable)
Photos stay on your computer. Output: eval_results.csv. Share the table, not the photos.
"""
import csv, pathlib, sys
from datetime import date
from main import _read_image_full, build_response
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
            full = _read_image_full(p.read_bytes()); codes, text, size = full["codes"], full["reading"]["text"], full["size"]
        except Exception as e:
            rows.append({"file": p.name, "problem": f"could not read: {e}"}); continue
        full = build_response(codes, text, size, full["reading"])  # the same code path as the live /scan route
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

USAGE = """Usage:  python eval_photos.py FOLDER_WITH_PHOTOS [truth.csv]

  FOLDER_WITH_PHOTOS  a folder of .jpg, .png or .webp photos of medicine packs, for example C:\\Users\\you\\Downloads\\packs
  truth.csv           optional: what is really printed on each pack (see truth_template.csv)
Photos stay on your computer. Results are written to eval_results.csv in the current folder."""

if __name__ == "__main__":
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        sys.exit(USAGE)
    if not pathlib.Path(args[0]).is_dir():
        sys.exit(f"Folder not found: {args[0]}\n\n{USAGE}")
    if len(args) > 1 and not pathlib.Path(args[1]).is_file():
        sys.exit(f"truth.csv not found: {args[1]}\n\n{USAGE}")
    rows = run(args[0], args[1] if len(args) > 1 else None)
    if not rows:
        sys.exit(f"No .jpg, .png or .webp photos found in {args[0]}")
    cols = sorted({k for r in rows for k in r}, key=lambda k: ["file","size","read_batch","true_batch","batch_result","read_expiry","true_expiry","expiry_result","code_found","has_qr","verdict","expected_verdict","verdict_result","problem"].index(k))
    with open("eval_results.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(rows)
    for r in rows: print({k: v for k, v in r.items() if v != ""})
    print(f"\n{len(rows)} photos -> eval_results.csv")
