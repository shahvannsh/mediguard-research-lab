"""HANDMADE test set: fictional pack labels with known answers, for measuring the reader. Not real products, not evidence.

Usage: python make_synthetic_set.py out_folder      (creates images + truth.csv)
Then:  MEDIGUARD_DEMO_ALERTS=1 python eval_photos.py out_folder out_folder/truth.csv
"""
import csv, io, pathlib, random, sys
import zxingcpp
from PIL import Image, ImageDraw, ImageFilter, ImageFont

CODE = "(01)00012345678905(10){b}(17){e}"   # valid GTIN check digit
CASES = [  # name, batch printed, expiry printed, code batch, code expiry (YYMMDD), expected verdict
    ("match", "AB123", "12/2027", "AB123", "271200", "no_warning_signs_found"),
    ("batch_mismatch", "ZZ999", "12/2027", "AB123", "271200", "warning_signs"),
    ("expiry_mismatch", "AB123", "06/2027", "AB123", "271200", "warning_signs"),
    ("expired", "AB123", "01/2024", "AB123", "240100", "warning_signs"),
    ("bad_gtin", "AB123", "12/2027", "AB123", "271200", "warning_signs"),
    ("no_code_in_date", "AB123", "12/2027", None, None, "could_not_check"),
    ("no_code_expired", "AB123", "01/2024", None, None, "warning_signs"),
    ("demo_alert_match", "ZD777", "12/2027", None, None, "warning_signs"),
    ("unreadable", "AB123", "12/2027", "AB123", "271200", "could_not_check"),
]

def make(name, pb, pe, cb, ce, rng):
    img = Image.new("RGB", (900, 450), (rng.randint(225, 255),) * 3)
    prod = "ZEDROL 10mg Tablets\n" if name == "demo_alert_match" else "Fixture Tablets IP\n"
    ImageDraw.Draw(img).multiline_text((30, 40), f"{prod}B.No: {pb}\nExp: {pe}", fill="black", font=ImageFont.load_default(size=rng.choice([40, 44, 48])), spacing=18)
    if cb:
        code = CODE.format(b=cb, e=ce)
        if name == "bad_gtin": code = code.replace("00012345678905", "00012345678906")
        qr = zxingcpp.write_barcode(zxingcpp.BarcodeFormat.QRCode, code, width=260, height=260)
        img.paste(Image.fromarray(qr).convert("RGB"), (610, 150))
    if name == "unreadable":
        img = img.resize((90, 45)).filter(ImageFilter.GaussianBlur(1)).resize((900, 450))
    return img

if __name__ == "__main__":
    out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    rng = random.Random(1)  # fixed seed: the same set every time
    with open(out / "truth.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["file", "batch", "expiry", "has_qr", "expected_verdict"])
        for name, pb, pe, cb, ce, verdict in CASES:
            make(name, pb, pe, cb, ce, rng).save(out / f"{name}.png")
            m, y = pe.split("/"); w.writerow([f"{name}.png", pb, f"{y}-{m}", "yes" if cb else "no", verdict])
    print(f"{len(CASES)} synthetic labels written to {out}")
