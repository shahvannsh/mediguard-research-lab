"""Rebuilds records from CSV files converted from CDSCO alert PDFs, and writes a DRAFT for human review.

Usage: python draft_from_cdsco_csv.py spurious|nsq input.csv YYYY-MM output.csv
The converted files split each record over many lines, so this is best-effort. Rows with a suspicious batch
number are flagged in the review_flags column. Check the draft against the official PDF before importing.
"""
import csv, re, sys

SOURCE = "https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/"  # the official page that lists the PDFs

def cell(row, i): return row[i].strip() if i < len(row) else ""
def join(parts, sep=" "): return re.sub(r"\s+", " ", sep.join(p for p in parts if p)).strip()

def flags_for(batch, wrapped):
    f = []
    if not batch or len(batch) < 3: f.append("batch missing or very short")
    if re.fullmatch(r"[A-Za-z]{3}-\d{2}", batch): f.append("batch looks like a date: the spreadsheet probably corrupted it")
    if wrapped: f.append("batch was split across lines: check it")
    return f

DATE = re.compile(r"^[A-Za-z]{3}-\d{2}$")

def parse_nsq(rows):
    """Page layouts shift, so each record's first line is read by pattern, not by column position:
    S.No, product..., batch, manufacture date, expiry date, manufacturer, result..., laboratory."""
    out, cur = [], None
    for r in rows:
        cells = [(i, c.strip()) for i, c in enumerate(r) if c.strip()]
        if cells and cells[0][0] == 0 and cells[0][1].isdigit():
            vals = [c for _, c in cells]
            dates = [k for k, c in enumerate(vals) if DATE.match(c)]
            flags = []
            if len(dates) >= 3 and dates[1] == dates[0] + 1 and dates[2] == dates[1] + 1:
                batch_at = dates[0]
                flags.append("batch looks like a date: the spreadsheet corrupted it; take it from the PDF")
            elif len(dates) >= 2 and dates[1] == dates[0] + 1 and dates[0] >= 2:
                batch_at = dates[0] - 1
            else:
                out.append({"product": "", "batch": "", "result": "", "flags": ["could not read this row: check the PDF"], "cols": [], "bcol": -1}); cur = out[-1]; continue
            prod_cells = cells[1:batch_at]
            cur = {"product": [c for _, c in prod_cells], "batch": vals[batch_at], "bcol": cells[batch_at][0], "pcols": {i for i, _ in prod_cells},
                   "result": vals[-2] if len(vals) > 2 else "", "flags": flags}
            out.append(cur)
        elif cur is not None and cells:
            for i, c in cells:
                if i in cur.get("pcols", ()): cur["product"].append(c)
                elif i == cur.get("bcol"):
                    cur["batch"] += c; cur["flags"].append("batch was split across lines: check it")
    recs = []
    for c in out:
        batch = c["batch"]
        recs.append({"product": join(c["product"]) if isinstance(c["product"], list) else c["product"], "batch": batch, "manufacturer": "",
                     "result": c["result"], "flags": c["flags"] + (["batch missing or very short"] if len(batch) < 3 else [])})
    return recs

def parse_spurious(rows):
    blocks, cur = [], None
    for r in rows:
        if cell(r, 8) == "The actual":
            cur = []; blocks.append(cur)
        if cur is not None:
            cur.append(r)
    out = []
    for b in blocks:
        batch_parts = [cell(r, 2) for r in b if cell(r, 2)]
        batch = batch_parts[0] if batch_parts else ""
        out.append({"product": join([cell(r, 1) for r in b]), "batch": batch, "manufacturer": "", "result": "Spurious (under investigation)",
                    "flags": flags_for(batch, False) + (["more than one entry in the batch column (maybe two strengths): check the PDF"] if len(batch_parts) > 1 else [])})
    return out

if __name__ == "__main__":
    kind, src, month, dest = sys.argv[1:5]
    with open(src, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    recs = parse_spurious(rows) if kind == "spurious" else parse_nsq(rows)
    with open(dest, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["product", "batch", "manufacturer", "kind", "month", "source", "review_flags"])
        for r in recs:
            k = "spurious" if kind == "spurious" or r["result"].lower().startswith("spurious") else "nsq"
            w.writerow([r["product"], r["batch"], r["manufacturer"], k, month, SOURCE, "; ".join(r["flags"])])
    print(f"{len(recs)} records, {sum(bool(r['flags']) for r in recs)} flagged -> {dest}")
