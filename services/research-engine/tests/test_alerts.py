import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from alerts import check

# SYNTHETIC records: not real alerts.
REC = [{"product": "Fixture Tablets IP (Zedrol)", "batch": "ab-123", "manufacturer": "x", "kind": "spurious", "month": "2026-01", "source": "https://example.test/a.pdf"},
       {"product": "Other Syrup (Quixol)", "batch": "ZZ9", "manufacturer": "y", "kind": "nsq", "month": "2026-02", "source": "https://example.test/b.pdf"}]

def test_needs_batch_and_product_word():
    f, hit = check(REC, "AB123", "ZEDROL 10 mg strip"); assert hit and f[0]["level"] == "warning" and "spurious" in f[0]["text"]
    assert not check(REC, "AB123", "SOMETHING ELSE")[1]      # batch alone is not enough
    assert not check(REC, "AB124", "ZEDROL")[1]              # no fuzzy batch matching
    assert not check(REC, None, "ZEDROL")[1]

def test_nsq_is_not_called_counterfeit():
    f, hit = check(REC, "ZZ9", "quixol"); assert hit and "not necessarily counterfeit" in f[0]["text"]

def test_empty_data_and_no_match_are_honest():
    assert "No official alert list is loaded" in check([], "A", "B")[0][0]["text"]
    assert "does not mean the medicine is safe" in check(REC, "NOPE", "ZEDROL")[0][0]["text"]

def test_who_and_demo_authorities_are_named(monkeypatch, tmp_path):
    who = [dict(REC[0], authority="WHO")]
    assert "WHO alert for" in check(who, "AB123", "ZEDROL")[0][0]["text"]
    import alerts
    monkeypatch.setenv("MEDIGUARD_DEMO_ALERTS", "1")
    assert all(r["authority"] == "DEMO" for r in alerts.load(tmp_path / "none.jsonl"))
    assert "DEMONSTRATION DATA" in check(alerts.load(tmp_path / "none.jsonl"), "ZD777", "ZEDROL")[0][0]["text"]
    monkeypatch.delenv("MEDIGUARD_DEMO_ALERTS")
    assert alerts.load(tmp_path / "none.jsonl") == []
