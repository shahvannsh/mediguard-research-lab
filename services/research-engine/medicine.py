"""Finds the medicine name and strength in text read from a pack. Rough on purpose: a candidate is only a hint, never a verdict."""
import re

STRENGTH = re.compile(r"(?<![\w.])(\d+(?:\.\d+)?)\s?(mg|mcg|µg|ug|g|ml|iu|%)(?![a-z])", re.I)
FORMS = r"tablets?|capsules?|syrup|suspension|injection|drops|cream|ointment|gel|solution|sachet|inhaler|lotion|powder"
NOISE = set("""each film coated tablet tablets capsule capsules syrup suspension injection drops cream ointment gel solution sachet inhaler lotion powder
contains containing contain ip bp usp per strip strips of pack mrp rs inclusive taxes all batch mfg mfd exp date lot store below protect from light moisture
dosage as directed physician keep out reach children schedule prescription only the and for use oral dry place cool manufactured marketed by ltd pvt limited""".split())
PRIVATE = re.compile(r"patient|name\s*:|\bdr\.?\b|\bmr\.?\b|\bmrs\.?\b|\bms\.?\b|address|phone|mobile|aadhaar|@|\d{7,}", re.I)

def strengths(text):
    seen, out = set(), []
    for n, u in STRENGTH.findall(text):
        s = f"{n} {u.lower().replace('µg', 'mcg').replace('ug', 'mcg')}"
        if s not in seen: seen.add(s); out.append(s)
    return out[:4]

def candidates(text, limit=3):
    """Up to three guesses at the medicine's name, from the lines near the top that mention a form or a strength."""
    out = []
    for line in [l.strip() for l in text.splitlines() if l.strip()][:14]:
        if PRIVATE.search(line) or not (re.search(rf"\b({FORMS})\b", line, re.I) or STRENGTH.search(line)):
            continue
        words = [w for w in re.findall(r"[A-Za-z][A-Za-z\-]{2,}", STRENGTH.sub(" ", line)) if w.lower() not in NOISE]
        words = words[:3]
        if not any(len(w) >= 4 for w in words): continue
        st = strengths(line)
        name = " ".join(words)
        if name.lower() not in [c["name"].lower() for c in out]:
            out.append({"name": name, "strength": st[0] if st else None, "query": " ".join([name] + st[:1])})
    return out[:limit]

def safe_query(q):
    """The only text that may be sent to an outside service: a short, plain drug-name string."""
    q = (q or "").strip()
    if not q or len(q) > 60 or PRIVATE.search(q) or not re.fullmatch(r"[A-Za-z0-9 .%+/\-]+", q): return None
    return q
