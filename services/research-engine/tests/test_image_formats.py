import io, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import pytest
from PIL import Image
from fastapi.testclient import TestClient
import main

def encode(fmt):
    b = io.BytesIO(); Image.new("RGB", (64, 64), "white").save(b, fmt); return b.getvalue()

@pytest.mark.parametrize("fmt", ["TIFF", "GIF", "BMP", "PDF"])
def test_other_image_formats_are_refused_before_decoding(fmt, monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s")
    r = TestClient(main.app).post("/scan", content=encode(fmt), headers={"x-engine-secret": "s"})
    assert r.status_code == 422 and "JPEG, PNG or WebP" in r.text

@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_allowed_formats_still_read(fmt):
    codes, text, size = main._read_image(encode(fmt))
    assert size == (64, 64)

def test_code_never_uses_pillow_imagemath():
    """The open Pillow advisory CVE-2026-137940 concerns ImageMath. This guard keeps our reason for accepting it true."""
    for f in pathlib.Path(__file__).parents[1].glob("*.py"):
        assert "ImageMath" not in f.read_text(encoding="utf-8").replace("ImageMath (", "") or f.name == "test_image_formats.py", f.name
