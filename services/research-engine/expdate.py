"""ExpDate: real photos of expiry dates (Seker & Ahn 2022, KIST, CC BY 4.0: cite the paper).
https://felizang.github.io/expdate/

  python -m pip install gdown
  python expdate.py get          downloads about 660 MB into datasets/
  python expdate.py test 50      runs MediGuard's reader on 50 test photos (no number = all 665)
"""
import hashlib, json, pathlib, random, re, sys, zipfile

ROOT = pathlib.Path(__file__).parent / "datasets"
DRIVE_ID = "1ZyDjpA807OkYFN2ZKgkk9ps1s-UCELSn"
SHA256 = "31dff6e0045ab6f4683c9e20b5dd04fedd751c174b681193744a013637e38da6"
MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()

def get():
    import gdown
    ROOT.mkdir(exist_ok=True)
    path = ROOT / "Products-Real.zip"
    if not path.exists():
        gdown.download(id=DRIVE_ID, output=str(path))
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    if digest.hexdigest() != SHA256:
        sys.exit("The file does not match the expected checksum. Delete datasets/Products-Real.zip and try again.")
    with zipfile.ZipFile(path) as z:
        z.extractall(ROOT)
    print("Ready in", ROOT)

def truth(entry):
    """'YYYY-MM' for the labelled expiry date, or None when the label has no month or year."""
    for box in entry.get("ann", []):
        if box.get("cls") != "exp":
            continue
        part = {p["cls"]: str(p.get("transcription", "")).strip().upper() for p in box.get("dmy_ann", [])}
        year, month = re.sub(r"\D", "", part.get("year", "")), part.get("month", "")
        if month[:3] in MONTHS:
            month = str(MONTHS.index(month[:3]) + 1)
        if len(year) in (2, 4) and month.isdigit() and 1 <= int(month) <= 12:
            return f"{year if len(year) == 4 else '20' + year}-{int(month):02d}"
    return None

def test(limit=None, read=None):
    found = sorted(ROOT.rglob("evaluation/annotations.json"))
    if not found:
        sys.exit("Dataset not found. Run: python expdate.py get")
    if read is None:
        import ocr
        read = ocr.read
    from PIL import Image, ImageOps
    folder = found[0].parent
    labels = [(n, truth(e)) for n, e in json.loads(found[0].read_text(encoding="utf-8")).items()]
    labels = [x for x in labels if x[1]]
    random.Random(1).shuffle(labels)          # the same sample every run
    count = {"right": 0, "wrong": 0, "not read": 0}
    for i, (name, want) in enumerate(labels[:limit], 1):
        img = ImageOps.exif_transpose(Image.open(folder / "images" / name)).convert("RGB")
        img.thumbnail((2000, 2000))
        got = read(img)["expiry"]
        count["not read" if not got else "right" if str(got).startswith(want) else "wrong"] += 1
        print(f"{i}/{len(labels[:limit])} {name}: label {want}, read {got}", flush=True)
    print("Month and year of expiry:", count)
    return count

if __name__ == "__main__":
    if sys.argv[1:2] == ["get"]:
        get()
    elif sys.argv[1:2] == ["test"]:
        test(int(sys.argv[2]) if len(sys.argv) > 2 else None)
    else:
        sys.exit(__doc__)
