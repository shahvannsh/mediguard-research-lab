"""Guardrails that do not depend on any AI model: emergency wording, personal details, and off switches."""
import os, re

def switched_off(name):
    return os.environ.get(name, "").strip().lower() in ("off", "false", "0", "no")

# Errs towards concern: "no rash" also matches. A false alarm only adds the urgent advice.
EMERGENCY = re.compile(r"\b(unwell|feel(s|ing)? (very )?(sick|ill|bad|dizzy)|vomit\w*|throw(ing|n)? up|threw up|faint\w*|collaps\w*|unconscious|passed out|not waking"
                       r"|seizures?|fits|convulsion\w*|(can'?t|cannot|hard to|trouble|difficulty) breath\w*|breathless\w*|chest pain|swelling|swollen|rash|bleeding|overdose\w*|dizzy|poison\w*)\b", re.I)
_TOOK = re.compile(r"\b(take|taken|took|swallow\w*|consumed)\b", re.I)
_UNWELL = re.compile(r"\b(unwell|sick|ill|symptom\w*)\b", re.I)

def emergency(answers):
    for a in answers or []:
        said, asked = str(a.get("a", "")), str(a.get("q", ""))
        if EMERGENCY.search(said) or (said.strip().lower().startswith("yes") and _TOOK.search(asked) and _UNWELL.search(asked)):
            return True
    return False

_HIDE = [
    (re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+"), "[email removed]"),
    (re.compile(r"(?<![\w)])(\+?91[- ]?)?[6-9]\d{4}[- ]?\d{5}(?!\w)"), "[phone removed]"),
    (re.compile(r"(?<![\w)])\d{4} \d{4} \d{4}(?!\w)"), "[ID number removed]"),
    # text after a personal label, up to the end of the line
    (re.compile(r"(?im)\b(patient(?:'s)?(?: name)?|doctor|address|date of birth|d\.?o\.?b\.?|uhid|mrn|aadhaar)(\s*[:\-])[^\n]*"), r"\1\2 [removed]"),
    (re.compile(r"(?m)\b(Mr|Mrs|Ms|Smt|Shri)\b\.? +[A-Z][A-Za-z]+( +[A-Z][A-Za-z]+){0,2}"), "[name removed]"),
    (re.compile(r"(?i)\b(my name is|i am called) +\w+( +[A-Z]\w+)?"), r"\1 [removed]"),
]

def redact(text):
    """Removes personal details it can recognise. A name with no label or title cannot be recognised."""
    for pattern, replacement in _HIDE:
        text = pattern.sub(replacement, text)
    return text

def scrub(scans, answers):
    """Copies with personal details removed. Batch and expiry fields are left as they are."""
    scans = [{**s, **({"ocrText": redact(s["ocrText"])} if s.get("ocrText") else {}), **({"codes": [redact(c) for c in s["codes"]]} if s.get("codes") else {})} for s in scans]
    return scans, [{k: redact(str(v)) for k, v in a.items()} for a in answers]
