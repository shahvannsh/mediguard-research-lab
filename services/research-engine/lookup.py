"""Online lookups, kept apart from the checker so that offline mode can never reach them.

Two public sources, both on a short allow-list:
  * CDSCO's public alert lists: whole months are downloaded in the background and kept; matching happens HERE, so a batch number never leaves.
  * RxNorm (US National Library of Medicine): asked what a medicine name is. Only a short name string is sent, never a photo or batch.
Every answer is cached; every failure falls back to the offline data."""
import hashlib, json, os, pathlib, re, threading, time
from datetime import date
from urllib.parse import urlencode, urlparse

import import_cdsco_jsonl as _conv
import medicine as _med

ALLOWED = {"rxnav.nlm.nih.gov", "cdscoonline.gov.in"}
MAX_BYTES = 3_000_000
UA = "MediGuard/1.0 (medicine pack checker; read-only lookups)"
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
CDSCO = "https://cdscoonline.gov.in/CDSCO/"
RX = "https://rxnav.nlm.nih.gov/REST/"

import safeguards

class Unavailable(Exception):
    pass

def server_mode():
    if safeguards.switched_off("MEDIGUARD_ONLINE_LOOKUP"): return "offline"
    return "offline" if os.environ.get("MEDIGUARD_MODE", "auto").strip().lower() == "offline" else "auto"

def resolve(requested):
    """('auto' | 'offline', why). The server setting wins, then the user's choice."""
    if server_mode() == "offline": return "offline", "This server is set to offline."
    if (requested or "").lower() == "offline": return "offline", "You chose an offline check."
    return "auto", ""

def _default_get(url, timeout):
    import httpx
    r = httpx.get(url, timeout=timeout, headers={"user-agent": UA}, follow_redirects=False)
    return r.status_code, r.content[:MAX_BYTES + 1]

get = _default_get          # tests replace this; nothing else may make a network call
_last_cdsco = [0.0]; _pace = threading.Lock()

def cache_dir():
    p = pathlib.Path(os.environ.get("MEDIGUARD_CACHE_DIR") or pathlib.Path(__file__).parent / "data" / "cache"); p.mkdir(parents=True, exist_ok=True); return p

def _decode(b):
    try: return b.decode("utf-8")
    except UnicodeDecodeError: return b.decode("cp1252", errors="replace")

def fetch(url, ttl, timeout=4.0):
    """(text, age_seconds). Fresh cache first; then the network; if the network fails, an old cached copy is better than nothing."""
    u = urlparse(url)
    if u.scheme != "https" or u.hostname not in ALLOWED: raise Unavailable("address not on the allow-list")
    f = cache_dir() / (hashlib.sha256(url.encode()).hexdigest()[:40] + ".json")
    cached = json.loads(f.read_text(encoding="utf-8")) if f.exists() else None
    age = time.time() - f.stat().st_mtime if cached else None
    if cached and age < ttl: return cached["body"], age
    try:
        if u.hostname == "cdscoonline.gov.in":          # be polite to a public site: at least 2 seconds between calls
            with _pace:
                time.sleep(max(0.0, 2.0 - (time.time() - _last_cdsco[0]))); _last_cdsco[0] = time.time()
        status, body = get(url, timeout)
        if status != 200: raise Unavailable(f"answered {status}")
        if len(body) > MAX_BYTES: raise Unavailable("answer too large")
        text = _decode(body)
    except Unavailable:
        if cached: return cached["body"], age
        raise
    except Exception as e:
        if cached: return cached["body"], age
        raise Unavailable(type(e).__name__) from e
    tmp = f.with_suffix(".tmp"); tmp.write_text(json.dumps({"url": url, "body": text}), encoding="utf-8"); tmp.replace(f)
    return text, 0.0

# ---------- live alert lists ----------
def recent_months(n, today=None):
    t = today or date.today(); y, m = t.year, t.month; out = []
    for _ in range(n):
        out.append((y, m)); m -= 1
        if m == 0: y, m = y - 1, 12
    return out

def rows_to_records(text, kind, month, url):
    d = json.loads(text); rows = d.get("aaData")
    if not isinstance(rows, list) or d.get("iTotalRecords") != len(rows): raise Unavailable("incomplete list")
    out = []
    for r in rows:
        rec = _conv.convert({"brand_name": r.get("str_brand_name"), "product_name": r.get("str_product_name") or r.get("product_name_from_dtl"),
                             "batch_no": r.get("str_batch_no"), "manufacturer_name": (r.get("str_manufactured_by") or r.get("str_spurious_manufactured_by") or "").split(",")[0],
                             "month": month, "source_url": url}, kind)
        if rec: out.append({**rec, "live": True})
    return out

class Live:
    def __init__(self): self.lock = threading.Lock(); self.records = []; self.status = {"ok": False, "refreshedAt": None, "months": [], "entries": 0, "error": None}
    def refresh(self, months=3, today=None):
        recs, ok, err = [], [], None
        for y, m in recent_months(months, today):
            iso = f"{y}-{m:02d}"
            for kind, fn in (("nsq", "filteredNsqDrugTable"), ("spurious", "filteredSpuriousDrugTable")):
                url = CDSCO + fn + "?" + urlencode({"month": f"{MONTHS[m - 1]}-{y}", "source": "All", "tab": kind})
                try:
                    text, _ = fetch(url, ttl=6 * 3600, timeout=20); recs += rows_to_records(text, kind, iso, url)
                    if iso not in ok: ok.append(iso)
                except (Unavailable, ValueError, KeyError) as e:
                    err = f"{iso} {kind}: {e}"
        with self.lock:
            if ok: self.records = recs        # a failed refresh keeps the previous data
            self.status = {"ok": bool(ok), "refreshedAt": time.time() if ok else self.status["refreshedAt"], "months": sorted(ok), "entries": len(self.records) if ok else self.status["entries"], "error": err}
        return self.status
    def snapshot(self):
        with self.lock: return list(self.records), dict(self.status)

live = Live()

def refresh_loop():
    while True:
        try:
            if server_mode() != "offline": live.refresh()
        except Exception: pass
        time.sleep(float(os.environ.get("LIVE_REFRESH_HOURS", "6")) * 3600)

def combined(local, mode):
    """Local records plus live ones (online only). Duplicates are dropped."""
    if mode == "offline": return local
    liv, _ = live.snapshot(); seen = {(re.sub(r"\W", "", r["product"].lower()), re.sub(r"\W", "", r["batch"].lower()), r["month"]) for r in local}
    return local + [r for r in liv if (re.sub(r"\W", "", r["product"].lower()), re.sub(r"\W", "", r["batch"].lower()), r["month"]) not in seen]

# ---------- what is this medicine? ----------
def identify(cands):
    """The best RxNorm match for the first candidate that gets one, or None. Raises Unavailable when the service cannot be reached."""
    for c in cands[:2]:
        q = _med.safe_query(c["query"])
        if not q: continue
        text, _ = fetch(RX + "approximateTerm.json?" + urlencode({"term": q, "maxEntries": "3"}), ttl=24 * 3600, timeout=3.0)
        found = (json.loads(text).get("approximateGroup") or {}).get("candidate") or []
        best = max(found, key=lambda x: float(x.get("score", 0)), default=None)
        if not best or float(best.get("score", 0)) < 80: continue
        name = best.get("name")
        if not name:
            props, _ = fetch(RX + f"rxcui/{int(best['rxcui'])}/properties.json", ttl=24 * 3600, timeout=3.0)
            name = (json.loads(props).get("properties") or {}).get("name")
        if name: return {"name": name, "rxcui": str(best["rxcui"]), "score": float(best["score"]), "matchedText": q}
    return None

# ---------- the report that goes back with a scan ----------
def describe(requested, mode, why, local, medicine_info, ident, ident_state):
    liv, st = live.snapshot()
    months = sorted({r["month"] for r in local}); live_months = st["months"]
    cd = {"id": "cdsco_live", "name": "CDSCO live alert lists", "entries": st["entries"], "asOf": max(live_months) if live_months else None,
          "refreshedAt": st["refreshedAt"], "status": "skipped" if mode == "offline" else ("used" if st["ok"] else "unavailable")}
    rx = {"id": "rxnorm", "name": "RxNorm drug names (US National Library of Medicine)",
          "status": "skipped" if mode == "offline" else ident_state}
    online = [s["status"] for s in (cd, rx) if s["status"] not in ("skipped", "not_needed")]
    overall = "offline" if mode == "offline" else "offline_fallback" if not any(s in ("used", "no_match") for s in online) else "online" if all(s in ("used", "no_match") for s in online) else "online_partial"
    return {"requested": requested or "auto", "mode": overall, "reason": why,
            "sources": [{"id": "local_alerts", "name": "Alert lists saved on this server", "status": "used" if local else "empty", "entries": len(local), "asOf": max(months) if months else None}, cd, rx],
            "medicine": {"strengths": medicine_info["strengths"], "readAs": medicine_info["candidates"][0]["query"] if medicine_info["candidates"] else None,
                         "possibleMatch": ident}}
