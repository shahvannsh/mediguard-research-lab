"""Compares ways of reading a pack on FICTIONAL labels with typical problems added (blur, shading, noise, glare, tilt, tiny text, light-on-dark).
This measures the software on drawn text. It is NOT a substitute for real packs: run eval_photos.py on those too.

Usage:  python bench_ocr.py [samples_per_problem=3]        (takes a few minutes)
        OCR_MODEL=medium python bench_ocr.py               (compare the bigger model, if it can be downloaded)"""
import io, random, string, sys, time
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import ocr

def truth_for(rng):
    batch = "".join(rng.choice("ABCDEFGHJKLMNPRSTUVWXYZ") for _ in range(2)) + "".join(rng.choice("0123456789") for _ in range(rng.choice([4, 5])))
    return batch, rng.randint(1, 12), rng.randint(2027, 2030)

def render(batch, month, year, rng, size=34, dark=False):
    w, h = 960, 640
    base = np.linspace(190, 215, w)[None, :, None].repeat(h, 0).repeat(3, 2) + np.random.default_rng(rng.randint(0, 9999)).normal(0, 4, (h, w, 3))
    img = Image.fromarray(np.clip(base, 0, 255).astype("uint8"))
    d = ImageDraw.Draw(img); f = ImageFont.load_default(size=size)
    ink, bg = ((235, 235, 235), (40, 50, 70)) if dark else ((45, 45, 50), None)
    if dark: img = Image.new("RGB", (w, h), bg); d = ImageDraw.Draw(img)
    for i, line in enumerate(["SAMPLE TABLETS IP 500 mg", f"B.No: {batch}", f"MFG: 01/{year - 2}", f"EXP: {month:02d}/{year}", "Mfd by: Fictional Pharma Ltd"]):
        d.text((50, 50 + i * int(size * 2.1)), line, fill=ink, font=f)
    return img

def _curve(a, amp):
    import cv2
    h, w = a.shape[:2]; xs, ys = np.meshgrid(np.arange(w, dtype="float32"), np.arange(h, dtype="float32"))
    return cv2.remap(a, xs, ys + amp * np.sin(xs / w * 2 * np.pi * 1.5).astype("float32"), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

def degrade(img, kind, rng):
    """Harsh versions of everyday problems, chosen so that a good reader still makes some mistakes."""
    a = np.array(img).astype("float32"); h, w = a.shape[:2]; g = np.random.default_rng(rng.randint(0, 9999))
    if kind == "blur": return img.filter(ImageFilter.GaussianBlur(4.2))
    if kind == "low contrast": return Image.fromarray((a * 0.12 + 160 * 0.88).astype("uint8"))
    if kind == "shading": return Image.fromarray(np.clip(a * np.linspace(0.12, 1.0, w)[None, :, None] ** 1.5, 0, 255).astype("uint8"))
    if kind == "noise": return Image.fromarray(np.clip(a + g.normal(0, 60, a.shape), 0, 255).astype("uint8"))
    if kind == "jpeg": b = io.BytesIO(); img.resize((w // 3, h // 3)).save(b, "JPEG", quality=4); return Image.open(b).convert("RGB").resize((w, h))
    if kind == "glare":
        over = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(over)
        for r, al in ((330, 120), (280, 190), (230, 235), (180, 255)): d.ellipse((480 - r, 300 - r * .55, 480 + r, 300 + r * .55), fill=(255, 255, 255, al))
        return Image.alpha_composite(img.convert("RGBA"), over).convert("RGB")
    if kind == "tilt": return img.rotate(rng.choice([-14, 14]), resample=Image.BICUBIC, fillcolor=(200, 200, 200))
    if kind == "perspective": return img.transform(img.size, Image.PERSPECTIVE, (1, 0.12, 0, 0.04, 1.0, 0, 0.0004, 0), Image.BICUBIC, fillcolor=(200, 200, 200))
    if kind == "curved pack": return Image.fromarray(_curve(a.astype("uint8"), 16))
    if kind == "combined": 
        x = np.clip(a * np.linspace(0.25, 1.0, w)[None, :, None] + g.normal(0, 38, a.shape), 0, 255).astype("uint8")
        return Image.fromarray(x).filter(ImageFilter.GaussianBlur(2.6)).rotate(rng.choice([-6, 6]), resample=Image.BICUBIC, fillcolor=(190, 190, 190))
    if kind == "light on dark": return Image.fromarray(np.clip(a + g.normal(0, 30, a.shape), 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.6))
    return img

PROBLEMS = ["clean", "blur", "low contrast", "shading", "noise", "jpeg", "glare", "tilt", "perspective", "curved pack", "tiny text", "light on dark", "combined"]

def make_set(n, seed=7):
    rng = random.Random(seed); out = []
    for kind in PROBLEMS:
        for _ in range(n):
            b, m, y = truth_for(rng)
            img = render(b, m, y, rng, size=13 if kind == "tiny text" else 34, dark=(kind == "light on dark"))
            out.append((kind, degrade(img, kind, rng).convert("RGB"), b, m, y))
    return out

def score(read_result, b, m, y):
    got_b = read_result["batch"]; e = read_result["expiry"]
    return {"batch_ok": got_b == b, "batch_wrong": bool(got_b) and got_b != b, "exp_ok": bool(e) and (e.year, e.month) == (y, m), "exp_wrong": bool(e) and (e.year, e.month) != (y, m)}

def run(strategy, data):
    rows = []
    for kind, img, b, m, y in data:
        t = time.time(); r = ocr.read(img, strategy); rows.append({"kind": kind, "secs": time.time() - t, **score(r, b, m, y)})
    return rows

def table(rows, title):
    print(f"\n{title}")
    print(f"{'problem':14s} {'batch ok':>9s} {'expiry ok':>10s} {'WRONG b/e':>10s}")
    for k in PROBLEMS:
        r = [x for x in rows if x["kind"] == k]; n = len(r)
        print(f"{k:14s} {sum(x['batch_ok'] for x in r):>6d}/{n:<2d} {sum(x['exp_ok'] for x in r):>7d}/{n:<2d} {sum(x['batch_wrong'] for x in r):>5d}/{sum(x['exp_wrong'] for x in r):<4d}")
    n = len(rows)
    print(f"{'ALL':14s} {sum(x['batch_ok'] for x in rows):>6d}/{n:<2d} {sum(x['exp_ok'] for x in rows):>7d}/{n:<2d} {sum(x['batch_wrong'] for x in rows):>5d}/{sum(x['exp_wrong'] for x in rows):<4d}  avg {sum(x['secs'] for x in rows) / n:.1f}s per photo")

if __name__ == "__main__":
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    print("model:", ocr.model_in_use()); data = make_set(n)
    for strategy, title in (("baseline", "BASELINE: quick read, then a large read if needed (the old behaviour)"), ("vote", "NEW: quick read, then enhanced and inverted versions, readings vote")):
        table(run(strategy, data), title)
