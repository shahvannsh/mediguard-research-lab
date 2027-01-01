"""Reads text from a photo. Tries the photo as it is, then enhanced versions of it, and lets the readings vote.

Each reading is a list of (text, confidence) lines. The caller gets the combined text (for matching names and batches)
and, per field, the value most readings agree on, with a confidence."""
import os, re
from collections import Counter, defaultdict
import numpy as np
import extract as _extract
import enhance as _enhance

_engine_cache = {}

def _model_setting():
    return os.environ.get("OCR_MODEL", "small").strip().lower()   # small (bundled), medium (downloads once), tiny

def engine():
    """One reader, loaded once. If the chosen model cannot be loaded (for example a download is blocked) the bundled small one is used."""
    if "e" not in _engine_cache:
        from rapidocr import RapidOCR
        want = _model_setting()
        params = {"Global.max_side_len": 2000}
        if want in ("tiny", "medium"):
            params.update({"Det.ocr_version": "PP-OCRv6", "Det.model_type": want, "Rec.ocr_version": "PP-OCRv6", "Rec.model_type": want})
        try:
            _engine_cache["e"], _engine_cache["model"] = RapidOCR(params=params), want
        except Exception:
            _engine_cache["e"], _engine_cache["model"] = RapidOCR(params={"Global.max_side_len": 2000}), "small (fallback: " + want + " could not be loaded)"
    return _engine_cache["e"]

def model_in_use():
    engine(); return _engine_cache["model"]

# ---- versions of the photo ----
def enhanced(rgb):
    """Evens out lighting and sharpens print: helps on foil and shaded packs."""
    import cv2
    g = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8)).apply(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY))
    soft = cv2.GaussianBlur(g, (0, 0), 1.2)
    return cv2.cvtColor(cv2.addWeighted(g, 1.6, soft, -0.6, 0), cv2.COLOR_GRAY2RGB)

def inverted(rgb):
    """Light print on a dark background, like white text on a blue strip."""
    return 255 - enhanced(rgb)

VARIANTS = {"original": lambda a: a, "enhanced": enhanced, "inverted": inverted}

def lines_of(result):
    txts = list(result.txts or []); scores = list(result.scores or [1.0] * len(txts))
    return list(zip(txts, scores))

def run_pass(rgb, use_cls=False):
    return lines_of(engine()(rgb, use_cls=use_cls))

# ---- fields and voting ----
def fields_of(lines):
    """Batch and expiry candidates from one reading, each with the confidence of the line it came from."""
    out = {"batch": [], "expiry": []}
    for text, score in lines:
        f = _extract.extract(text)
        if f["batch"]: out["batch"].append((f["batch"], score))
        if f["expiry"]: out["expiry"].append((f["expiry"], score))
    return out

def vote(readings):
    """readings: list of line lists. A value wins if it has more votes than any other; a tie gives nothing rather than a guess."""
    pool = {"batch": defaultdict(list), "expiry": defaultdict(list)}
    for lines in readings:
        seen = {"batch": set(), "expiry": set()}
        for k, cands in fields_of(lines).items():
            for v, s in cands:
                if v not in seen[k]: seen[k].add(v); pool[k][v].append(s)     # one vote per reading
    result = {}
    for k, cands in pool.items():
        ranked = sorted(cands.items(), key=lambda kv: (len(kv[1]), max(kv[1])), reverse=True)
        if not ranked: result[k] = (None, 0.0, 0); continue
        top, runner = ranked[0], ranked[1] if len(ranked) > 1 else None
        if runner and len(runner[1]) == len(top[1]) and abs(max(runner[1]) - max(top[1])) < 0.05:
            result[k] = (None, 0.0, 0); continue                       # genuine conflict: do not guess
        result[k] = (top[0], round(max(top[1]), 2), len(top[1]))
    return result

def union_text(readings):
    seen, out = set(), []
    for lines in readings:
        for t, _ in lines:
            key = re.sub(r"\W", "", t.upper())
            if key and key not in seen: seen.add(key); out.append(t)
    return "\n".join(out)

def done(v):  # enough to stop looking: both fields found, by at least one reading, with decent confidence
    return all(v[k][0] and v[k][1] >= 0.8 for k in ("batch", "expiry"))

def read(img, strategy="vote", enough=None, max_passes=None):
    """img: a PIL RGB image already limited to 2000 px. enough(text) -> True lets the caller stop early, for example when the
    batch printed in a QR code has already been found in the text. Returns {text, batch, expiry, conf, votes, passes}."""
    from PIL import Image
    max_passes = max_passes or int(os.environ.get("OCR_MAX_PASSES", "4"))
    quick = img.copy(); quick.thumbnail((1280, 1280)); q = np.array(quick)
    readings = [run_pass(q)]; used = ["original"]
    v = vote(readings)
    if strategy != "baseline":
        for name in ("enhanced", "inverted"):
            if done(v) or (enough and enough(union_text(readings))) or len(readings) >= max_passes - 1: break
            readings.append(run_pass(VARIANTS[name](q))); used.append(name); v = vote(readings)
    if not (done(v) or (enough and enough(union_text(readings)))) and len(readings) < max_passes:          # last resort: the larger photo with the rotation check
        readings.append(run_pass(np.array(img), use_cls=True)); used.append("large"); v = vote(readings)
    # Repairs, only for a field no reading has seen at all. They can fill a gap; they never change or settle an earlier reading.
    if strategy == "vote" and os.environ.get("OCR_ENHANCE", "on").strip().lower() != "off":
        seen = [fields_of(lines) for lines in readings]
        missing = [k for k in ("batch", "expiry") if not any(f[k] for f in seen)]
        extra = []
        for name, repair in _enhance.REPAIRS.items():
            if not missing or (enough and enough(union_text(readings + extra))): break
            fixed = repair(np.array(img))
            if fixed is None: continue
            extra.append(run_pass(fixed)); used.append(name)
            found = vote(extra)
            for k in [k for k in missing if found[k][0]]:
                v[k] = found[k]; missing.remove(k)
        readings += extra
    text = union_text(readings)
    return {"text": text, "batch": v["batch"][0], "expiry": v["expiry"][0], "conf": {"batch": v["batch"][1], "expiry": v["expiry"][1]}, "votes": {"batch": v["batch"][2], "expiry": v["expiry"][2]}, "passes": used}
