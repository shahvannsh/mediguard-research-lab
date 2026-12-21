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
