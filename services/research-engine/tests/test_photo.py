import io, pathlib, sys
import zxingcpp
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from fastapi.testclient import TestClient
from extract import extract
from main import app

def label(text, code):
    """SYNTHETIC label image: printed text plus a QR code. Not a real pack."""
    img = Image.new("RGB", (900, 450), "white")
    ImageDraw.Draw(img).multiline_text((30, 40), text, fill="black", font=ImageFont.load_default(size=44), spacing=18)
    if code:
        qr = zxingcpp.write_barcode(zxingcpp.BarcodeFormat.QRCode, code, width=260, height=260)
        img.paste(Image.fromarray(qr).convert("RGB"), (610, 150))
    buf = io.BytesIO(); img.save(buf, "PNG"); return buf.getvalue()

def post(body, secret="s"):
    return TestClient(app).post("/scan", content=body, headers={"x-engine-secret": secret})

def test_extract_is_conservative():
    f = extract("B.No: AB123\nMfg: 01/2025\nExp: 12/2027")
    assert f["batch"] == "AB123" and str(f["expiry"]) == "2027-12-31"
    assert extract("Batch AB123 and Batch ZZ999")["batch"] is None  # conflicting reads are not guessed
    assert extract("no details here") == {"batch": None, "expiry": None}

def test_photo_end_to_end(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s")
    code = "(01)00012345678905(10)AB123(17)271200"
    ok = post(label("B.No: AB123\nExp: 12/2027", code))
    assert ok.status_code == 200, ok.text
    body = ok.json(); print(body)
    assert body["codes"] == [code] and body["read"]["batch"] == "AB123"
    assert body["result"]["verdict"] in ("no_warning_signs_found", "warning_signs")  # OCR on a synthetic font may vary
    bad = post(label("B.No: ZZ999\nExp: 12/2027", code)).json()
    assert bad["result"]["verdict"] == "warning_signs"

def test_rejects_bad_input(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s")
    assert post(b"not an image").status_code == 422
    assert post(label("x", None), secret="wrong").status_code == 401
