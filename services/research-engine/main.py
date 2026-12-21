import hmac, io, json, os, zipfile
import pandas as pd
from fastapi import FastAPI, Header, HTTPException, Request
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
import io
from datetime import date as _date
from PIL import Image
import alerts as _alerts
import extract as _extract
from scan import assess

Image.MAX_IMAGE_PIXELS = 40_000_000
MAX_IMAGE = 8 * 1024 * 1024
_ocr = None

def _read_image(data: bytes):
    import numpy as np, zxingcpp
    global _ocr
    img = Image.open(io.BytesIO(data))
    if img.format not in ("JPEG", "PNG", "WEBP"):
        raise ValueError("use a JPEG, PNG or WebP photo")
    img.load()
    img = img.convert("RGB")
    size = img.size
    if max(size) < 1200:  # small photos read badly; enlarging helps a little
        img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
    img.thumbnail((2000, 2000))
    codes = [b.text for b in zxingcpp.read_barcodes(img) if b.text]
    if _ocr is None:
        from rapidocr import RapidOCR
        _ocr = RapidOCR()
    text = "\n".join(_ocr(np.array(img)).txts or [])
    return codes, text, size

def build_response(codes, text, size):
    fields = _extract.extract(text)
    result = assess(codes[0] if codes else None, fields["batch"], fields["expiry"], _date.today())
    found, hit = _alerts.check(_alerts.load(), fields["batch"], text)
    result["findings"] += found
    if hit:
        result["verdict"] = "warning_signs"
    if max(size) < 800:
        result["findings"].insert(0, {"level": "info", "text": f"The photo is small ({size[0]}x{size[1]} pixels). Take a close, sharp photo of the batch and expiry print, ideally 1000 pixels or wider."})
    if not fields["batch"] and not codes and not hit:
        result["verdict"] = "could_not_check"
        result["findings"].append({"level": "info", "text": "No batch number, expiry date or QR code could be read, so there was nothing to check. Photograph the printed batch and expiry (often on the flap of the box or the foil edge)."})
    return {"imageSize": size, "codes": codes[:3], "read": {"batch": fields["batch"], "expiry": fields["expiry"] and fields["expiry"].isoformat()},
            "ocrText": text[:1500], "result": result}

@app.post("/scan")
async def scan(request: Request, x_engine_secret: str = Header("")):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(x_engine_secret.encode(), secret.encode()):
        raise HTTPException(401)
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_IMAGE:
            raise HTTPException(413)
    try:
        codes, text, size = await run_in_threadpool(_read_image, bytes(data))
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception:
        raise HTTPException(422, "the photo could not be read")
    return build_response(codes, text, size)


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

@app.post("/assist")
async def assist_route(body: _Assist, x_engine_secret: str = Header("")):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(x_engine_secret.encode(), secret.encode()):
        raise HTTPException(401)
    if not os.environ.get("ANTHROPIC_API_KEY"):
        raise HTTPException(503, "AI help is not configured")
    return await run_in_threadpool(_assist.run, [s.model_dump() for s in body.scans], [a.model_dump() for a in body.answers], body.round)


@app.get("/alerts/summary")
async def alerts_summary(x_engine_secret: str = Header("")):
    secret = os.environ.get("ENGINE_SECRET", "")
    if not secret or not hmac.compare_digest(x_engine_secret.encode(), secret.encode()):
        raise HTTPException(401)
    recs = _alerts.load()
    by = {}
    for r in recs:
        by[r.get("authority", "CDSCO")] = by.get(r.get("authority", "CDSCO"), 0) + 1
    return {"records": len(recs), "latestMonth": max((r["month"] for r in recs), default=None), "byAuthority": by}
