"""Finds QR codes and barcodes. zxing-cpp is tried first. If it finds nothing, two small neural networks
(WeChat QR: one locates the code, one enlarges it) try for a QR code. A decoded code has passed the QR
format's own error check. Needs OpenCV 4 with contrib modules; without it this step is skipped."""
import os, pathlib
import numpy as np

MODELS = pathlib.Path(__file__).parent / "models" / "wechat_qrcode"

def neural_qr(img):
    """img: a PIL RGB image. Returns the decoded texts, or an empty list."""
    if os.environ.get("QR_MODEL", "on").strip().lower() == "off":
        return []
    try:
        import cv2
        reader = cv2.wechat_qrcode_WeChatQRCode(*(str(MODELS / f) for f in ("detect.prototxt", "detect.caffemodel", "sr.prototxt", "sr.caffemodel")))
        texts, _ = reader.detectAndDecode(np.array(img)[:, :, ::-1].copy())
        return [t for t in texts if t]
    except Exception:
        return []   # wrong OpenCV version or missing model files: the scan carries on without it

def read(img):
    import zxingcpp
    return [b.text for b in zxingcpp.read_barcodes(img) if b.text] or neural_qr(img)
