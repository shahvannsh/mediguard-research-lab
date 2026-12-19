"""Finds batch number and expiry in OCR text. Returns None instead of guessing."""
import re
from calendar import monthrange
from datetime import date

MONTHS = {m: i for i, m in enumerate(["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"], 1)}
BATCH = re.compile(r"(?:\bB\.?\s?NO\.?|\bBATCH\s*(?:NO\.?)?|\bBN\b)\s*[:.\-]?\s*([A-Z0-9][A-Z0-9\-/]{2,19})", re.I)
EXPIRY = re.compile(r"\bEXP(?:IRY)?\.?\s*(?:DATE|DT)?\.?\s*[:.\-]?\s*([A-Z0-9][A-Z0-9 /.\-]{3,12})", re.I)

def _year(y):
    y = int(y)
    return y + 2000 if y < 100 else y

def parse_date(s):
    s = s.strip().upper()
    try:
        if m := re.match(r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b", s):
            return date(_year(m[3]), int(m[2]), int(m[1]))
        if m := re.match(r"^(\d{1,2})[/.\-](\d{2}|\d{4})\b", s):
            y, mo = _year(m[2]), int(m[1])
            return date(y, mo, monthrange(y, mo)[1])  # month/year means end of that month
        if m := re.match(r"^([A-Z]{3})[A-Z]*[ /.\-]*(\d{2}|\d{4})\b", s):
            y, mo = _year(m[2]), MONTHS[m[1]]
            return date(y, mo, monthrange(y, mo)[1])
    except (ValueError, KeyError):
        pass
    return None

def _unique(values):
    values = {v for v in values if v}
    return values.pop() if len(values) == 1 else None  # none found, or conflicting readings

def extract(text: str):
    batches = [m[1].upper() for m in BATCH.finditer(text) if not m[1].isalpha()]  # a word like "NO" is not a batch
    return {"batch": _unique(batches), "expiry": _unique([parse_date(m[1]) for m in EXPIRY.finditer(text)])}
