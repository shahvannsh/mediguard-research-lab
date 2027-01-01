import hmac, io, json, os, re, zipfile
import envfile
envfile.load()   # settings from the .env file in this folder, if there is one
import pandas as pd
from fastapi import FastAPI, Header, HTTPException, Query, Request
from starlette.concurrency import run_in_threadpool
from audit import audit

app = FastAPI(docs_url=None, openapi_url=None)
MAX_BYTES, MAX_UNZIPPED, MAX_ROWS = 5 * 1024 * 1024, 50 * 1024 * 1024, 50_000

def analyse(data: bytes, kind: str, label: str):
    if kind == "xlsx":
        if sum(i.file_size for i in zipfile.ZipFile(io.BytesIO(data)).infolist()) > MAX_UNZIPPED:
            raise ValueError("workbook is too large when unpacked")
        df = pd.read_excel(io.BytesIO(data), nrows=MAX_ROWS + 1)  # first sheet only
    else:
        df = pd.read_csv(io.BytesIO(data), nrows=MAX_ROWS + 1)
    if len(df) > MAX_ROWS or df.shape[1] > 200:
        raise ValueError("limit is 50,000 rows and 200 columns")
    df.columns = df.columns.astype(str)
    out = {"columnNames": list(df.columns), "preview": json.loads(df.head(10).to_json(orient="values", date_format="iso"))}
    if label:
        out["report"] = audit(df, label)
    return out

@app.post("/audit")
async def run(request: Request, kind: str, label: str = "", x_engine_secret: str = Header("")):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(x_engine_secret.encode(), secret.encode()):
        raise HTTPException(401)
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_BYTES:
            raise HTTPException(413)
    try:
        return await run_in_threadpool(analyse, bytes(data), kind, label)
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception:
        raise HTTPException(422, "the file could not be read")

# ---- photo scan: images are processed in memory and never written to disk ----
import io, time
from datetime import date as _date
from PIL import Image, UnidentifiedImageError
import alerts as _alerts
import lookup as _lookup
import medicine as _medicine
import scan as _scan
import extract as _extract
from scan import assess

Image.MAX_IMAGE_PIXELS = 40_000_000
MAX_IMAGE = 8 * 1024 * 1024
import ocr as _ocr_mod

def _warm_up():
    """Loads every model at start-up so the first real scan is not slow."""
    try:
        import numpy as np, zxingcpp  # noqa: F401
        _ocr_mod.engine()(np.full((80, 200, 3), 255, dtype="uint8"), use_cls=True)
    except Exception:
        pass  # a failed warm-up only means the first scan is slow

import threading
_busy = threading.BoundedSemaphore(int(os.environ.get("SCAN_CONCURRENCY", "2")))  # photo reading is heavy: only a few at once
app.router.on_startup.append(lambda: threading.Thread(target=_warm_up, daemon=True).start())
# in the background, keep the latest CDSCO months up to date (does nothing when the server is set to offline)
app.router.on_startup.append(lambda: threading.Thread(target=_lookup.refresh_loop, daemon=True).start())

def _read_image_full(data: bytes):
    """Opens the photo, reads any QR or barcode, then reads the text. Returns everything the scan needs."""
    import zxingcpp
    try:  # only these three decoders may run; TIFF, GIF, PDF and the rest are refused before any decoding starts
        img = Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"])
    except UnidentifiedImageError:
        raise ValueError("use a JPEG, PNG or WebP photo")
    img.load()
    img = img.convert("RGB")
    size = img.size
    if max(size) < 1200:  # small photos read badly; enlarging helps a little
        img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
    img.thumbnail((2000, 2000))
    codes = [b.text for b in zxingcpp.read_barcodes(img) if b.text]
    coded = _scan.parse_gs1(codes[0]) if codes else None
    enough = (lambda t: _scan.batch_in_text(coded["batch"], t)) if coded and coded["batch"] else None
    reading = _ocr_mod.read(img, "vote", enough=enough)
    return {"codes": codes, "size": size, "reading": reading}

def _read_image(data: bytes):
    """Older three-part form, kept for the tests and tools: codes, text, size."""
    r = _read_image_full(data)
    return r["codes"], r["reading"]["text"], r["size"]

def build_response(codes, text, size, reading=None, records=None):
    # With a full reading, batch and expiry come from the vote between passes; otherwise they are read from the text alone.
    fields = {"batch": reading["batch"], "expiry": reading["expiry"]} if reading else _extract.extract(text)
    result = assess(codes[0] if codes else None, fields["batch"], fields["expiry"], _date.today(), text)
    from_code = _scan.parse_gs1(codes[0]) if codes else None
    found, hit = _alerts.check(records if records is not None else _alerts.load(), fields["batch"], text)
    result["findings"] += found
    if hit:
        result["verdict"] = "warning_signs"
    if max(size) < 800:
        result["findings"].insert(0, {"level": "info", "text": f"The photo is small ({size[0]}x{size[1]} pixels). Take a close, sharp photo of the batch and expiry print, ideally 1000 pixels or wider."})
    if not fields["batch"] and not codes and not hit:
        result["verdict"] = "could_not_check"
        result["findings"].append({"level": "info", "text": "No batch number, expiry date or QR code could be read, so there was nothing to check. Photograph the printed batch and expiry (often on the flap of the box or the foil edge)."})
    if from_code:
        exp = _scan.expiry_date(from_code["expiry"]) if from_code["expiry"] else None
        from_code = {"gtin": from_code["gtin"], "batch": from_code["batch"], "expiry": exp and exp.isoformat()}
    return {"imageSize": size, "fromCode": from_code, "codes": codes[:3], "read": {"batch": fields["batch"], "expiry": fields["expiry"] and fields["expiry"].isoformat()},
            "ocrText": text[:1500], "result": result,
            "reading": {"model": _ocr_mod.model_in_use(), "passes": reading["passes"], "confidence": reading["conf"]} if reading else None}

@app.post("/scan")
async def scan(request: Request, mode: str = Query("", pattern="^(auto|offline)?$"), x_engine_secret: str = Header("")):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(x_engine_secret.encode(), secret.encode()):
        raise HTTPException(401)
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_IMAGE:
            raise HTTPException(413)
    if not _busy.acquire(blocking=False):  # checked before the try block, so the 503 is not turned into "unreadable photo"
        raise HTTPException(503, "busy")
    try:
        started = time.perf_counter()
        full = await run_in_threadpool(_read_image_full, bytes(data))
        read_ms = round((time.perf_counter() - started) * 1000)
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception:
        raise HTTPException(422, "the photo could not be read")
    finally:
        _busy.release()
    text = full["reading"]["text"]
    chosen, why = _lookup.resolve(mode)               # "offline" means nothing outside this server is contacted
    local = _alerts.load()
    out = build_response(full["codes"], text, full["size"], full["reading"], records=_lookup.combined(local, chosen))
    info = {"strengths": _medicine.strengths(text), "candidates": _medicine.candidates(text)}
    ident, state = None, "not_needed"
    if chosen == "auto" and info["candidates"]:      # only a short name string is sent, never the photo or the batch
        try:
            ident = await run_in_threadpool(_lookup.identify, info["candidates"]); state = "used" if ident else "no_match"
        except _lookup.Unavailable:
            state = "unavailable"
    out["lookup"] = _lookup.describe(mode, chosen, why, local, info, ident, state)
    extra = out["result"]["findings"]               # these lines are information only: they never change the verdict
    if ident:
        extra.append({"level": "info", "text": f"The product text looks like \"{ident['name']}\" in the US National Library of Medicine's drug-name list. This is reference information only and does not change the result."})
    if out["lookup"]["mode"] == "offline_fallback":
        extra.append({"level": "info", "text": "Online lookup was not available, so only the lists saved on this server were used."})
    return {**out, "readMs": read_ms}


# ---- AI explanation (text only: no photo leaves this service) ----
from pydantic import BaseModel, Field
import assist as _assist

class _Finding(BaseModel):
    level: str = Field(max_length=10); text: str = Field(max_length=700)
class _Scan(BaseModel):
    verdict: str = Field(max_length=30); findings: list[_Finding] = Field(max_length=20)
    batch: str | None = Field(None, max_length=40); expiry: str | None = Field(None, max_length=12)
    ocrText: str = Field("", max_length=1500); codes: list[str] = Field([], max_length=3)
class _Answer(BaseModel):
    q: str = Field(max_length=200); a: str = Field(max_length=300)
class _Assist(BaseModel):
    scans: list[_Scan] = Field(min_length=1, max_length=3); answers: list[_Answer] = Field([], max_length=5)
    round: int = Field(1, ge=1, le=2)
    offline: bool = False   # the person chose "Offline check only": do not send text to another computer

_ai_busy = threading.BoundedSemaphore(int(os.environ.get("AI_CONCURRENCY", "2")))

@app.post("/assist")
async def assist_route(body: _Assist, x_engine_secret: str = Header("")):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(x_engine_secret.encode(), secret.encode()):
        raise HTTPException(401)
    answers = [a.model_dump() for a in body.answers]
    urgent = _assist.safeguards.emergency(answers)   # the urgent advice must not depend on a model being available
    if not _assist.configured():
        if urgent: return _assist.add_urgent(_assist.FALLBACK, answers)
        raise HTTPException(503, "AI help is not configured")
    if not _ai_busy.acquire(blocking=False):   # a small local model may handle only one or two requests at a time
        if urgent: return _assist.add_urgent(_assist.FALLBACK, answers)
        raise HTTPException(503, "busy")
    try:
        return await run_in_threadpool(_assist.run, [s.model_dump() for s in body.scans], answers, body.round, offline=body.offline)
    finally:
        _ai_busy.release()


def _secret_ok(given: str):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(given.encode(), secret.encode()):
        raise HTTPException(401)

@app.get("/alerts/summary")
async def alerts_summary(x_engine_secret: str = Header("")):
    _secret_ok(x_engine_secret)
    recs = _alerts.load()
    count = lambda key: {k: sum(1 for r in recs if key(r) == k) for k in sorted({key(r) for r in recs})}
    months = count(lambda r: r["month"])
    loaded = _alerts.PATH.stat().st_mtime if _alerts.PATH.exists() else None
    return {"records": len(recs), "latestMonth": max(months, default=None), "earliestMonth": min(months, default=None),
            "byAuthority": count(lambda r: r.get("authority", "CDSCO")), "byKind": count(lambda r: r["kind"]),
            "months": [{"month": m, "count": months[m]} for m in sorted(months, reverse=True)[:24]],
            "loadedAt": loaded and _date.fromtimestamp(loaded).isoformat(), "live": _lookup.live.snapshot()[1], "mode": _lookup.server_mode()}

PAGE = 25

@app.get("/alerts/search")
async def alerts_search(q: str = Query("", max_length=100), kind: str = Query("", pattern="^(nsq|spurious)?$"),
                        authority: str = Query("", pattern="^(CDSCO|WHO|DEMO)?$"), month: str = Query("", pattern=r"^(20\d\d-(0[1-9]|1[0-2]))?$"),
                        page: int = Query(1, ge=1, le=40), x_engine_secret: str = Header("")):
    _secret_ok(x_engine_secret)
    needle = re.sub(r"[^A-Z0-9]", "", q.upper())
    def match(r):
        hay = re.sub(r"[^A-Z0-9]", "", f"{r['product']}{r['batch']}{r.get('manufacturer', '')}".upper())
        return ((not needle or needle in hay) and (not kind or r["kind"] == kind) and (not month or r["month"] == month)
                and (not authority or r.get("authority", "CDSCO") == authority))
    found = sorted((r for r in _alerts.load() if match(r)), key=lambda r: (r["month"], r["product"].lower()), reverse=False)
    found.sort(key=lambda r: r["month"], reverse=True)
    rows = [{"product": r["product"], "batch": r["batch"], "manufacturer": r.get("manufacturer", ""), "kind": r["kind"], "month": r["month"],
             "authority": r.get("authority", "CDSCO"), "source": r["source"]} for r in found[(page - 1) * PAGE: page * PAGE]]
    return {"total": len(found), "page": page, "pageSize": PAGE, "capped": len(found) > 40 * PAGE, "rows": rows}


@app.get("/alerts/check")
async def alerts_check(product: str = Query(..., min_length=2, max_length=200), batch: str = Query(..., min_length=2, max_length=60),
                       x_engine_secret: str = Header("")):
    _secret_ok(x_engine_secret)
    recs = _alerts.load()
    findings, hit = _alerts.check(recs, batch, product)
    return {"hit": hit, "findings": findings, "records": len(recs), "latestMonth": max((r["month"] for r in recs), default=None)}


@app.post("/alerts/refresh")
async def alerts_refresh(x_engine_secret: str = Header("")):
    """Fetch the latest CDSCO months now (normally this happens in the background every few hours)."""
    _secret_ok(x_engine_secret)
    if _lookup.server_mode() == "offline":
        raise HTTPException(409, "this server is set to offline")
    return await run_in_threadpool(_lookup.live.refresh)
