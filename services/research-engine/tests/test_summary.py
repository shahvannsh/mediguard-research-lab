import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from fastapi.testclient import TestClient
from main import app

def test_summary_needs_secret_and_counts(monkeypatch):
    c = TestClient(app)
    assert c.get("/alerts/summary").status_code == 401
    monkeypatch.setenv("ENGINE_SECRET", "s")
    monkeypatch.setenv("MEDIGUARD_DEMO_ALERTS", "1")
    body = c.get("/alerts/summary", headers={"x-engine-secret": "s"}).json()
    assert body["byAuthority"].get("DEMO", 0) >= 1 and body["records"] >= 1

def test_search_filters_pages_and_keeps_provenance(monkeypatch, tmp_path):
    import alerts, json
    rows = [{"product": f"Fixture {i}", "batch": f"AB{i:03d}", "manufacturer": "Maker", "kind": "nsq" if i % 2 else "spurious", "month": "2026-0%d" % (1 + i % 3), "source": "https://cdsco.gov.in/x"} for i in range(60)]  # SYNTHETIC
    f = tmp_path / "a.jsonl"; f.write_text("\n".join(json.dumps(r) for r in rows))
    monkeypatch.setattr(alerts, "PATH", f); monkeypatch.setenv("ENGINE_SECRET", "s")
    c, h = TestClient(app), {"x-engine-secret": "s"}
    assert c.get("/alerts/search").status_code == 401
    everything = c.get("/alerts/search", headers=h).json()
    assert everything["total"] == 60 and len(everything["rows"]) == 25 and everything["rows"][0]["source"].startswith("https://cdsco")
    assert c.get("/alerts/search?q=ab007", headers=h).json()["total"] == 1       # case and punctuation do not matter
    assert c.get("/alerts/search?kind=spurious", headers=h).json()["total"] == 30
    assert c.get("/alerts/search?kind=bogus", headers=h).status_code == 422 and c.get("/alerts/search?page=99", headers=h).status_code == 422
    s = c.get("/alerts/summary", headers=h).json()
    assert s["byKind"] == {"nsq": 30, "spurious": 30} and s["months"][0]["month"] == "2026-03" and s["loadedAt"]

def test_check_endpoint_uses_the_scanner_rules(monkeypatch, tmp_path):
    import alerts, json
    f = tmp_path / "a.jsonl"; f.write_text(json.dumps({"product": "Zedrol Tablets", "batch": "AB-123", "manufacturer": "", "kind": "spurious", "month": "2026-01", "source": "https://cdsco.gov.in/x"}))  # SYNTHETIC
    monkeypatch.setattr(alerts, "PATH", f); monkeypatch.setenv("ENGINE_SECRET", "s")
    c, h = TestClient(app), {"x-engine-secret": "s"}
    assert c.get("/alerts/check?product=zedrol&batch=ab123", headers=h).json()["hit"] is True
    assert c.get("/alerts/check?product=other&batch=ab123", headers=h).json()["hit"] is False   # batch alone is not enough
    assert c.get("/alerts/check?product=zedrol&batch=ab123").status_code == 401
