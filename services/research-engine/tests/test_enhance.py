import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import numpy as np
import enhance, ocr

def test_repairs_return_pictures():
    a = np.full((120, 240, 3), 180, np.uint8)
    for repair in enhance.REPAIRS.values():
        out = repair(a)
        assert out is not None and out.dtype == np.uint8 and out.ndim == 3

def test_deblur_skips_a_sharp_picture():
    a = np.random.default_rng(1).integers(0, 255, (120, 240, 3), dtype=np.uint8)
    a = np.repeat(np.repeat(a[::8, ::8], 8, 0), 8, 1)
    assert enhance.deblurred(a) is None

def test_repairs_fill_a_gap_but_never_replace_a_reading(monkeypatch):
    from PIL import Image
    calls = []
    def fake(rgb, use_cls=False):
        calls.append(1)
        return [("B.No: AB123", 0.9)] if len(calls) <= 4 else [("B.No: ZZ999", 0.99), ("EXP 12/2027", 0.9)]
    monkeypatch.setattr(ocr, "run_pass", fake)
    r = ocr.read(Image.new("RGB", (100, 100)))
    assert r["batch"] == "AB123" and r["expiry"] is not None
