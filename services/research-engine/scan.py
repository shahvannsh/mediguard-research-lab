"""Turns scan findings into a cautious result. It never returns "genuine".

Inputs are what a scan found: the decoded QR/barcode text and fields read from the printed label.
This module does not read images and does not contact any manufacturer or regulator.
"""
import re
from datetime import date

AIS = {"01": 14, "10": None, "17": 6, "21": None}  # GS1 application identifiers we read; None = variable length

def parse_gs1(text: str):
    """Reads GS1 element strings: '(01)...(10)...' or raw with GS (\\x1d) separators. None if not GS1-style."""
    out = {}
    if "(" in text:
        pairs = re.findall(r"\((\d{2,4})\)([^(]*)", text)
        if not pairs or "".join(f"({a}){v}" for a, v in pairs) != text.strip():
            return None
        out = {a: v for a, v in pairs}
    else:
        i, raw = 0, text.strip()
        while i < len(raw):
            ai = raw[i:i + 2]
            if ai not in AIS:
                return None
            i += 2
            n = AIS[ai]
            if n is not None:
                value, i = raw[i:i + n], i + n
            else:
                end = raw.find("\x1d", i)
                value, i = (raw[i:], len(raw)) if end < 0 else (raw[i:end], end + 1)
            out[ai] = value
    return {"gtin": out.get("01"), "batch": out.get("10"), "expiry": out.get("17"), "serial": out.get("21")} if out else None

def gtin_ok(g):
    if not g or not g.isdigit() or len(g) not in (8, 12, 13, 14):
        return False
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(g[:-1])))
    return (10 - total % 10) % 10 == int(g[-1])

def expiry_date(yymmdd):
    try:
        y, m, d = 2000 + int(yymmdd[:2]), int(yymmdd[2:4]), int(yymmdd[4:])
        if d == 0:  # GS1 convention: day 00 means end of month
            d = 28
            while True:
                try: date(y, m, d + 1); d += 1
                except ValueError: break
        return date(y, m, d)
    except (ValueError, TypeError):
        return None

def norm(s): return re.sub(r"[^A-Z0-9]", "", (s or "").upper())

def assess(code_text, printed_batch, printed_expiry, today):
    """printed_expiry: a date or None. Returns {verdict, findings}."""
    findings, warn = [], False
    def add(level, text):
        nonlocal warn
        warn = warn or level == "warning"
        findings.append({"level": level, "text": text})
    coded = parse_gs1(code_text) if code_text else None
    printed_expiry_read = printed_expiry

    if not code_text:
        add("info", "No QR or barcode was provided. Only some brands are required to carry one, so this alone is not a warning sign.")
    elif not coded:
        add("info", "The code was read but is not in a format this app understands, so its contents could not be checked.")
    else:
        if coded["gtin"] and not gtin_ok(coded["gtin"]):
            add("warning", "The product number in the code fails its built-in check. The code may be misread or altered; rescan first.")
        exp = expiry_date(coded["expiry"]) if coded["expiry"] else None
        if exp and printed_expiry and exp != printed_expiry:
            add("warning", "The expiry date in the code does not match the expiry read from the pack. Photo text can be misread, so compare them by eye.")
        if coded["batch"] and printed_batch and norm(coded["batch"]) != norm(printed_batch):
            add("warning", "The batch number in the code does not match the batch read from the pack. Photo text can be misread, so compare them by eye.")
        add("info", "The code's contents were not confirmed with the manufacturer or a regulator.")
        printed_expiry = printed_expiry or exp
    if printed_expiry and printed_expiry < today:
        add("warning", "The medicine is past its expiry date. Do not use it.")
    if not printed_batch and not (coded and coded["batch"]):
        add("info", "No batch number was read.")

    # "No warning signs" needs a real cross-check: a readable code compared with the printed batch or expiry.
    compared = bool(coded) and ((coded["batch"] and printed_batch) or (coded["expiry"] and printed_expiry_read))
    verdict = "warning_signs" if warn else "no_warning_signs_found" if compared else "could_not_check"
    return {"verdict": verdict, "findings": findings,
            "advice": "This result cannot prove a medicine is genuine. If anything looks wrong, or you are unsure, ask a pharmacist before use and report suspected fakes to your state drug control office or CDSCO."}
