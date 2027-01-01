import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import cv2, numpy as np, pytest, zxingcpp
from PIL import Image
import codes

TEXT = "(01)00012345678905(10)AB123(17)271200"

def faint():
    c = np.full((900, 1200), 225, np.uint8)
    q = np.array(zxingcpp.write_barcode(zxingcpp.BarcodeFormat.QRCode, TEXT, width=260, height=260))
    c[300:300 + q.shape[0], 500:500 + q.shape[1]] = q
    c = 150 + (c.astype(float) - 128) * .05 + np.random.default_rng(1).normal(0, 2, c.shape)
    return Image.fromarray(c.clip(0, 255).astype(np.uint8)).convert("RGB")

@pytest.mark.skipif(not hasattr(cv2, "wechat_qrcode_WeChatQRCode") or not cv2.__version__.startswith("4"), reason="needs OpenCV 4 contrib")
def test_neural_reader_reads_a_faint_code():
    assert codes.neural_qr(faint()) == [TEXT]

def test_can_be_switched_off_and_blank_gives_nothing(monkeypatch):
    assert codes.read(Image.new("RGB", (300, 300), "white")) == []
    monkeypatch.setenv("QR_MODEL", "off")
    assert codes.neural_qr(faint()) == []
