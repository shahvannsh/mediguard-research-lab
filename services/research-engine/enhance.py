"""Classical computer-vision repairs for photos the reader could not read. They only rearrange light and pixels already
in the photo; no generative model is used, because one could invent a digit.
To see them:  python enhance.py photo.jpg output-folder"""
import sys, pathlib
import cv2
import numpy as np

def _rgb(gray):
    return cv2.cvtColor(gray, cv2.COLOR_GRAY2RGB)

def flattened(rgb):
    """Shadows and uneven light: divide by the estimated background, then stretch contrast."""
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    k = max(15, min(g.shape) // 12) | 1
    background = cv2.GaussianBlur(cv2.morphologyEx(g, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))), (0, 0), k / 3)
    return _rgb(cv2.normalize(cv2.divide(g, background, scale=255), None, 0, 255, cv2.NORM_MINMAX))

def cleaned(rgb):
    """Small or grainy photos: enlarge, remove noise, sharpen edges."""
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    factor = min(2.0, 2000 / max(g.shape))
    if factor > 1:
        g = cv2.resize(g, None, fx=factor, fy=factor, interpolation=cv2.INTER_CUBIC)
    g = cv2.fastNlMeansDenoising(g, None, 10, 7, 21)
    return _rgb(cv2.addWeighted(g, 1.8, cv2.GaussianBlur(g, (0, 0), 2), -0.8, 0))

def skew_angle(gray):
    """Tilt of the printed lines in degrees, from the Hough transform; 0 when unclear."""
    edges = cv2.Canny(gray, 50, 150)
    lines = cv2.HoughLinesP(edges, 1, np.pi / 360, 60, minLineLength=gray.shape[1] // 8, maxLineGap=20)
    if lines is None:
        return 0.0
    angles = [np.degrees(np.arctan2(y2 - y1, x2 - x1)) for x1, y1, x2, y2 in lines.reshape(-1, 4)]
    angles = [a for a in angles if abs(a) <= 30]
    return float(np.median(angles)) if angles else 0.0

def deskewed(rgb):
    """Turns a tilted photo level."""
    angle = skew_angle(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY))
    if abs(angle) < 2:
        return rgb
    h, w = rgb.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(rgb, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

def deblurred(rgb, sigma=4.0, k=0.005):
    """Out-of-focus photos: Wiener deconvolution, assuming a Gaussian blur. Returns None for a sharp photo,
    where it would only amplify noise."""
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    if cv2.Laplacian(cv2.medianBlur(g, 3), cv2.CV_64F).var() > 60:
        return None
    pad = 40
    x = np.pad(g.astype(float), pad, mode="reflect")
    fy = np.fft.fftfreq(x.shape[0])[:, None]
    fx = np.fft.fftfreq(x.shape[1])[None, :]
    blur = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    y = np.real(np.fft.ifft2(np.fft.fft2(x) * blur / (blur ** 2 + k)))[pad:-pad, pad:-pad]
    return _rgb(y.clip(0, 255).astype(np.uint8))

REPAIRS = {"deblurred": deblurred, "flattened": flattened, "cleaned": cleaned, "deskewed": deskewed}

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Use: python enhance.py photo.jpg output-folder")
    from PIL import Image, ImageOps
    img = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB")
    img.thumbnail((2000, 2000))
    out = pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    for name, repair in REPAIRS.items():
        fixed = repair(np.array(img))
        if fixed is not None:
            Image.fromarray(fixed).save(out / f"{name}.png")
    print(f"Saved the repaired versions in {out}")
