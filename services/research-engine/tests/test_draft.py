import csv, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from draft_from_cdsco_csv import parse_nsq
from import_alerts import read_rows

# SYNTHETIC rows imitating the converted layout: column positions differ between records, and one batch was turned into a date.
def line(*pairs, n=17):
    r = [""] * n
    for i, v in pairs: r[i] = v
    return r
ROWS = [
    line((0, "1"), (2, "Fixture Injection"), (5, "Jan-98"), (6, "Jan-25"), (8, "Dec-27"), (10, "M/s. A"), (13, "Assay"), (15, "CDL")),
    line((2, "5% (D5)")),
    line((0, "2"), (1, "Fixture Tablets"), (2, "ZX-100"), (3, "Feb-24"), (4, "Jan-26"), (5, "M/s. B"), (7, "Dissolution"), (8, "CDL")),
    line((1, "IP 10 mg")),
    line((0, "3"), (1, "Other"), (3, "AB12"), (4, "Oct-24"), (5, "Sep-26"), (6, "M/s. C"), (7, "Assay"), (8, "CDTL")),
]

def test_parses_shifting_layouts_and_flags_corrupted_batches():
    a, b, c = parse_nsq(ROWS)
    assert a["flags"] and "date" in a["flags"][0]
    assert (b["product"], b["batch"], b["flags"]) == ("Fixture Tablets IP 10 mg", "ZX-100", [])
    assert (c["product"], c["batch"]) == ("Other", "AB12")

def test_importer_skips_rows_still_flagged(tmp_path):
    p = tmp_path / "d.csv"
    p.write_text("product,batch,manufacturer,kind,month,source,review_flags\n"
                 "A Tabs,B1,,nsq,2026-01,https://cdsco.gov.in/a,check it\nA Tabs,B2,,nsq,2026-01,https://cdsco.gov.in/a,\n")
    rec, err = read_rows(p)
    assert [r["batch"] for r in rec] == ["B2"] and "still flagged" in err[0]
