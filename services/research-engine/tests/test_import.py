import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from import_alerts import read_rows

HEAD = "product,batch,manufacturer,kind,month,source\n"
OK = "Fixture Tablets,AB123,Maker,SPURIOUS,2026-01,https://cdsco.gov.in/x.pdf\n"  # SYNTHETIC row

def rows(tmp_path, body):
    p = tmp_path / "r.csv"; p.write_text(HEAD + body, encoding="utf-8"); return read_rows(p)

def test_accepts_official_rows(tmp_path):
    rec, err = rows(tmp_path, OK)
    assert not err and rec[0]["kind"] == "spurious"

def test_rejects_unofficial_and_malformed_rows(tmp_path):
    bad = ("X,B1,M,nsq,2026-01,https://news.example.test/a\n" "X,B2,M,nsq,2026-13,https://cdsco.gov.in/a\n"
           "X,,M,nsq,2026-01,https://cdsco.gov.in/a\n" "X,B3,M,fake,2026-01,https://cdsco.gov.in/a\n"
           "X,B4,M,nsq,2026-01,http://cdsco.gov.in/a\n" "X,B5,M,nsq,2026-01,https://cdsco.gov.in.evil.test/a\n")
    rec, err = rows(tmp_path, bad + OK + OK)
    assert len(rec) == 1 and len(err) == 7 and "duplicate" in err[-1]
