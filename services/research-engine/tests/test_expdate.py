"""Uses a two-photo stand-in laid out like ExpDate. Nothing is downloaded."""
import json, pathlib, sys, datetime
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from PIL import Image
import expdate

def entry(month, year):
    return {"ann": [{"cls": "exp", "dmy_ann": [{"cls": "month", "transcription": month}, {"cls": "year", "transcription": year}]}]}

def test_labels_and_scoring(tmp_path, monkeypatch):
    folder = tmp_path / "Products-Real" / "evaluation"
    (folder / "images").mkdir(parents=True)
    for n in ("a.jpg", "b.jpg"):
        Image.new("RGB", (50, 50)).save(folder / "images" / n)
    (folder / "annotations.json").write_text(json.dumps({"a.jpg": entry("AUG", "21"), "b.jpg": entry("12", "2027")}))
    monkeypatch.setattr(expdate, "ROOT", tmp_path)
    assert expdate.truth(entry("AUG", "21")) == "2021-08" and expdate.truth({"ann": []}) is None
    assert expdate.test(read=lambda i: {"expiry": datetime.date(2027, 12, 31)}) == {"right": 1, "wrong": 1, "not read": 0}
