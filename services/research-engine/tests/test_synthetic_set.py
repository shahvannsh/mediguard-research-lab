import csv, os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from eval_photos import run
from make_synthetic_set import CASES, make
import random

def test_reader_gets_every_handmade_case_right(tmp_path, monkeypatch):
    """SYNTHETIC labels in a clean font: this checks the pipeline, not real-world accuracy."""
    monkeypatch.setenv("MEDIGUARD_DEMO_ALERTS", "1")
    rng, truth = random.Random(1), []
    for name, pb, pe, cb, ce, verdict in CASES:
        make(name, pb, pe, cb, ce, rng).save(tmp_path / f"{name}.png")
        truth.append({"file": f"{name}.png", "batch": pb, "expiry": "", "has_qr": "", "expected_verdict": verdict})
    with open(tmp_path / "t.csv", "w", newline="") as f:
        w = csv.DictWriter(f, truth[0].keys()); w.writeheader(); w.writerows(truth)
    results = run(tmp_path, tmp_path / "t.csv")
    assert len(results) == len(CASES)
    assert [r["file"] for r in results if r.get("verdict_result") != "ok"] == []
