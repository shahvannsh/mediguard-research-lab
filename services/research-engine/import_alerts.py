"""Loads a reviewed CSV of CDSCO alert rows into data/alerts.jsonl.

Usage: python import_alerts.py my_rows.csv
CSV columns: product,batch,manufacturer,kind,month,source   (kind = spurious or nsq; month = YYYY-MM)
Rows with problems are reported and skipped. The source must be an official CDSCO or WHO page or PDF.
Rows with text in an optional review_flags column are skipped: a person must check them and clear the flag.
"""
import csv, json, re, sys
from urllib.parse import urlparse
from alerts import PATH

OFFICIAL = ("cdsco.gov.in", "cdscoonline.gov.in", "cdsco.mohfw.gov.in", "who.int", "www.who.int", "cdn.who.int")

def read_rows(path):
    records, errors, seen = [], [], set()
    with open(path, newline="", encoding="utf-8-sig") as f:
        for n, row in enumerate(csv.DictReader(f), start=2):
            r = {k: (row.get(k) or "").strip() for k in ("product", "batch", "manufacturer", "kind", "month", "source")}
            host = urlparse(r["source"]).hostname or ""
            problem = (
                "still flagged for review: check it against the official PDF, then clear review_flags" if (row.get("review_flags") or "").strip()
                else "missing product or batch" if not r["product"] or not r["batch"]
                else "kind must be spurious or nsq" if r["kind"].lower() not in ("spurious", "nsq")
                else "month must look like 2026-01" if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", r["month"])
                else "source must be an official CDSCO or WHO page" if not (urlparse(r["source"]).scheme == "https" and host in OFFICIAL)
                else None)
            key = (r["product"].lower(), re.sub(r"\W", "", r["batch"]).lower(), r["month"])
            if problem is None and key in seen:
                problem = "duplicate row"
            if problem:
                errors.append(f"line {n}: {problem}")
                continue
            seen.add(key)
            records.append({**r, "kind": r["kind"].lower(), "authority": "WHO" if host.endswith("who.int") else "CDSCO"})
    return records, errors

if __name__ == "__main__":
    records, errors = read_rows(sys.argv[1])
    for e in errors:
        print("skipped", e)
    PATH.write_text("".join(json.dumps(r) + "\n" for r in records), encoding="utf-8")
    print(f"wrote {len(records)} records to {PATH} ({len(errors)} skipped). Replaces the previous file.")
