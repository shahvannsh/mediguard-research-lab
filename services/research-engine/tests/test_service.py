import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from fastapi.testclient import TestClient
from main import app

def test_auth_report_and_errors(monkeypatch):
    c, data = TestClient(app), b"flag,label\n" + b"y,a\nn,b\n" * 30
    post = lambda body, secret="s", label="label": c.post(f"/audit?kind=csv&label={label}", content=body, headers={"x-engine-secret": secret})
    assert post(data).status_code == 401  # secret unset: closed
    monkeypatch.setenv("ENGINE_SECRET", "s")
    assert post(data, "wrong").status_code == 401
    assert post(data).json()["report"]["leaks"][0]["column"] == "flag"
    assert "report" not in post(data, label="").json()
    assert post(data, label="nope").status_code == 422
