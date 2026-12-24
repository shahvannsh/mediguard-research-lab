import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from fastapi.testclient import TestClient
import main

def test_scan_says_busy_instead_of_piling_up(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s")
    held = [main._busy.acquire(blocking=False) for _ in range(2)]   # use up every slot
    try:
        r = TestClient(main.app).post("/scan", content=b"x", headers={"x-engine-secret": "s"})
        assert r.status_code == 503
    finally:
        for ok in held:
            if ok: main._busy.release()
    assert TestClient(main.app).post("/scan", content=b"not an image", headers={"x-engine-secret": "s"}).status_code == 422  # slots are free again
