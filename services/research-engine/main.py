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
