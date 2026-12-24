"""Draws the illustrations for the "which photos work" guide. All packs are FICTIONAL and every image is stamped ILLUSTRATION.
Usage: python tools/make_guide_images.py apps/web/public/examples   (needs pillow and zxing-cpp)"""
import pathlib, random, sys
import zxingcpp
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

W, H = 640, 440
FONT = lambda n: ImageFont.load_default(size=n)

def pack(with_qr=True, text=True):
    img = Image.new("RGB", (W, H), (226, 232, 228)); d = ImageDraw.Draw(img)
    d.rounded_rectangle((24, 24, W - 24, H - 24), 18, fill=(250, 250, 247), outline=(150, 170, 165), width=3)
    d.rectangle((24, 24, W - 24, 92), fill=(11, 110, 117))
    d.text((44, 40), "SAMPLE TABLETS 500 mg", fill="white", font=FONT(30))
    if text:
        for i, line in enumerate(["Each tablet contains: Sample 500 mg", "B.No: AB123", "MFG: 01/2025", "EXP: 12/2027", "Mfd by: Fictional Pharma Ltd"]):
            d.text((44, 118 + i * 46), line, fill=(20, 30, 35), font=FONT(28 if i in (1, 3) else 24))
    if with_qr:
        qr = zxingcpp.write_barcode(zxingcpp.BarcodeFormat.QRCode, "(01)00012345678905(10)AB123(17)271200", width=170, height=170)
        img.paste(Image.fromarray(qr).convert("RGB"), (W - 24 - 190, H - 24 - 190))
    return img

def stamp(img, label):
    d = ImageDraw.Draw(img); d.rectangle((0, 0, 150, 26), fill=(30, 30, 30)); d.text((8, 5), "ILLUSTRATION", fill="white", font=FONT(15))
    return img

def glare(img):
    """A bright reflection that washes out the batch and expiry lines, as on shiny foil."""
    over = Image.new("RGBA", img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(over)
    for r, a in ((230, 70), (190, 110), (150, 160), (110, 215), (75, 255)):
        d.ellipse((250 - r, 235 - r * 0.55, 250 + r, 235 + r * 0.55), fill=(255, 255, 255, a))
    return Image.alpha_composite(img.convert("RGBA"), over).convert("RGB")

def tablets():
    img = Image.new("RGB", (W, H), (200, 190, 175)); d = ImageDraw.Draw(img); rng = random.Random(4)
    for _ in range(9):
        x, y = rng.randint(80, W - 80), rng.randint(70, H - 70)
        d.ellipse((x - 42, y - 42, x + 42, y + 42), fill=(246, 246, 242), outline=(200, 200, 195), width=3)
        d.line((x - 38, y, x + 38, y), fill=(215, 215, 210), width=3)
    return img

def closeup():
    """A close, sharp shot of just the batch and expiry lines: nothing cut off."""
    part = pack().crop((24, 108, 420, 300)); part = part.resize((W, int(part.height * W / part.width)), Image.LANCZOS)
    img = Image.new("RGB", (W, H), (226, 232, 228)); img.paste(part, (0, (H - part.height) // 2)); return img

def angled(img):
    return img.transform(img.size, Image.PERSPECTIVE, (1, 0.45, 0, 0.1, 1.15, -40, 0.0009, 0.0004), Image.BICUBIC, fillcolor=(226, 232, 228))

SETS = {
    "good-1": lambda: pack(),
    "good-2": lambda: closeup(),
    "bad-blurry": lambda: pack().filter(ImageFilter.GaussianBlur(7)),
    "bad-dark": lambda: ImageEnhance.Brightness(pack()).enhance(0.22),
    "bad-glare": lambda: glare(pack()),
    "bad-cropped": lambda: pack().crop((0, 0, 500, 330)).resize((W, H)),
    "bad-tiny": lambda: pack().resize((70, 48)).resize((W, H), Image.NEAREST),
    "bad-angled": lambda: angled(pack()),
    "bad-tablets": tablets,
}

if __name__ == "__main__":
    out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    for name, make in SETS.items():
        stamp(make().resize((480, int(480 * H / W))), name).save(out / f"{name}.jpg", quality=78, optimize=True)
    print(f"{len(SETS)} images in {out}")
