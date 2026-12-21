import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from import_cdsco_jsonl import convert, load_dir

SRC = "https://cdscoonline.gov.in/CDSCO/filteredNsqDrugTable?month=Jan-2026&source=All&tab=nsq"
ROW = {"batch_no": "AB123", "brand_name": "ZEDROL", "product_name": "Fixture Tablets", "manufacturer_name": "Maker", "month": "2026-01", "source_url": SRC}  # SYNTHETIC

def test_brand_is_kept_and_bad_rows_are_dropped():
    assert convert(ROW, "nsq")["product"] == "ZEDROL (Fixture Tablets)"
    assert convert(dict(ROW, brand_name="NA"), "nsq")["product"] == "Fixture Tablets"
    for bad in (dict(ROW, batch_no="NA"), dict(ROW, batch_no="x"), dict(ROW, source_url="https://news.example.test/a"), dict(ROW, month="January")):
        assert convert(bad, "nsq") is None

def test_directory_load_dedupes_and_filters_by_month(tmp_path):
    (tmp_path / "nsq").mkdir(); (tmp_path / "spurious").mkdir()
    rows = [ROW, ROW, dict(ROW, batch_no="OLD99", month="2020-05")]
    (tmp_path / "nsq" / "a.jsonl").write_text("\n".join(json.dumps(r) for r in rows))
    recs, _ = load_dir(tmp_path)
    assert [r["batch"] for r in recs] == ["AB123", "OLD99"]
    assert [r["batch"] for r in load_dir(tmp_path, "2024-01")[0]] == ["AB123"]
