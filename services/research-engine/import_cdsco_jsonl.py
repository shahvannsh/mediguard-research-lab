"""Converts the CDSCO alert records collected by github.com/s1d-labs/cdsco into data/alerts.jsonl.

Usage: python import_cdsco_jsonl.py path/to/cdsco/data [--from 2024-01]
Reads data/nsq/*.jsonl and data/spurious/*.jsonl. Every record must carry a cdscoonline.gov.in or cdsco.gov.in source address.
This is a THIRD-PARTY copy of public CDSCO data: it has no license file and may contain copying errors.
Download it yourself, check its terms with its author, and spot-check rows against https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug.
"""
import json, pathlib, re, sys
from urllib.parse import urlparse
from alerts import PATH
from import_alerts import OFFICIAL

BLANK = {"", "NA", "N/A", "-", "NIL", "NONE"}

def convert(row, kind):
    brand = (row.get("brand_name") or "").strip()
    name = (row.get("product_name") or row.get("product_name_from_dtl") or "").strip()
    product = name if brand.upper() in BLANK else (f"{brand} ({name})" if name else brand)
    batch = re.sub(r"\s+", " ", (row.get("batch_no") or "").strip())
    host = urlparse(row.get("source_url") or "").hostname or ""
    month = row.get("month") or ""
    if not product or len(batch) < 3 or batch.upper() in BLANK or host not in OFFICIAL or not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", month):
        return None
    return {"product": product, "batch": batch, "manufacturer": (row.get("manufacturer_name") or "").strip(), "kind": kind,
            "month": month, "source": row["source_url"], "authority": "CDSCO"}

def load_dir(data, since="0000-00"):
    records, skipped, seen = [], 0, set()
    for kind in ("nsq", "spurious"):
        for f in sorted(pathlib.Path(data, kind).glob("*.jsonl")):
            for line in f.read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                rec = convert(json.loads(line), kind)
                key = rec and (rec["product"].lower(), re.sub(r"\W", "", rec["batch"]).lower(), rec["month"])
                if rec is None or rec["month"] < since or key in seen:
                    skipped += rec is None
                    continue
                seen.add(key); records.append(rec)
    return records, skipped

if __name__ == "__main__":
    since = sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else "0000-00"
    records, skipped = load_dir(sys.argv[1], since)
    PATH.write_text("".join(json.dumps(r) + "\n" for r in records), encoding="utf-8")
    months = sorted({r["month"] for r in records})
    print(f"wrote {len(records)} records ({skipped} unusable rows skipped), months {months[0]} to {months[-1]}. Replaces the previous file.")
