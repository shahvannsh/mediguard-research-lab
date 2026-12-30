import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import numpy as np
import pytest
from PIL import Image
import ocr, scan

IMG = Image.new("RGB", (400, 300), "white")

def scripted(monkeypatch, passes):
    """Replaces the real reader with scripted answers, one list of (text, confidence) lines per pass."""
    calls = []
    def fake(rgb, use_cls=False):
        calls.append(use_cls); return passes[min(len(calls) - 1, len(passes) - 1)]
    monkeypatch.setattr(ocr, "run_pass", fake)
    return calls

def test_one_reader_is_shared():
    assert ocr.engine() is ocr.engine()          # a second copy would load all models again in the middle of a scan

def test_stops_after_the_first_pass_when_everything_was_found(monkeypatch):
    calls = scripted(monkeypatch, [[("B.No: AB123", 0.95), ("EXP: 12/2027", 0.93)]])
    r = ocr.read(IMG)
    assert calls == [False] and r["batch"] == "AB123" and str(r["expiry"]) == "2027-12-31" and r["passes"] == ["original"]

def test_tries_enhanced_versions_only_when_something_is_missing(monkeypatch):
    calls = scripted(monkeypatch, [[("B.No: AB123", 0.95)], [("EXP: 12/2027", 0.9)], [("nothing", 0.9)]])
    r = ocr.read(IMG)
    assert len(calls) == 2 and r["passes"] == ["original", "enhanced"]
    assert r["batch"] == "AB123" and r["expiry"] is not None       # one field from each pass

def test_readings_vote_and_a_tie_gives_nothing_rather_than_a_guess(monkeypatch):
    scripted(monkeypatch, [[("B.No: AB123", 0.9)], [("B.No: AB123", 0.9)], [("B.No: A8123", 0.9)], [("B.No: A8123", 0.9)]])
    assert ocr.read(IMG, max_passes=3)["batch"] == "AB123"          # two readings against one
    scripted(monkeypatch, [[("B.No: AB123", 0.9)], [("B.No: A8123", 0.9)]])
    tie = ocr.read(IMG, max_passes=2)
    assert tie["batch"] is None                                      # one against one: no guess

def test_caller_can_stop_early(monkeypatch):
    calls = scripted(monkeypatch, [[("Lot 203265", 0.9)]])
    r = ocr.read(IMG, enough=lambda text: "203265" in text)
    assert len(calls) == 1 and r["passes"] == ["original"]

def test_unloadable_model_falls_back_to_the_bundled_one(monkeypatch):
    import rapidocr
    made = []
    class Fake:
        def __init__(self, params=None):
            made.append(params)
            if params and params.get("Det.model_type") == "medium": raise RuntimeError("download blocked")
    monkeypatch.setattr(rapidocr, "RapidOCR", Fake); ocr._engine_cache.clear(); monkeypatch.setenv("OCR_MODEL", "medium")
    assert "fallback" in ocr.model_in_use() and len(made) == 2
    ocr._engine_cache.clear()

def test_lookalike_batches_ask_for_a_visual_check_instead_of_a_warning():
    from datetime import date
    code = "(01)00012345678905(10)AB0123(17)301031"
    r = scan.assess(code, "ABO123", date(2030, 10, 31), date(2026, 12, 1), "")      # letter O read instead of zero
    assert r["verdict"] != "warning_signs" and any("easy to misread" in f["text"] for f in r["findings"])
    r2 = scan.assess(code, "AB9999", date(2030, 10, 31), date(2026, 12, 1), "")     # a real difference still warns
    assert r2["verdict"] == "warning_signs"
    assert scan.same_but_lookalikes("AB0123", "ABO123") and not scan.same_but_lookalikes("AB0123", "AB0123")
