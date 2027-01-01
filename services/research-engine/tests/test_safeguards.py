import ast, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import pytest
from fastapi.testclient import TestClient
import assist, lookup, safeguards
from main import app

@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k in ("AI_PROVIDER", "AI_MODEL", "ANTHROPIC_API_KEY", "MEDIGUARD_MODE", "MEDIGUARD_AI", "MEDIGUARD_ONLINE_LOOKUP"):
        monkeypatch.delenv(k, raising=False)

YES = [{"q": "Did anyone take it and feel unwell?", "a": "yes"}]

@pytest.mark.parametrize("answers", [YES, [{"q": "q", "a": "My son is vomiting"}], [{"q": "q", "a": "she has trouble breathing"}]])
def test_emergency_wording_adds_urgent_advice_without_any_model(answers):
    r = assist.run([], answers, 2, chain=[])
    assert r["urgent_medical"] and r["escalate"] and r["advice"][0] == assist.URGENT and assist.FALLBACK["advice"][0] != assist.URGENT

def test_ordinary_answers_are_not_urgent():
    assert not safeguards.emergency([{"q": "Did anyone take it and feel unwell?", "a": "no"}, {"q": "Seal?", "a": "yes, intact"}])

def test_route_gives_urgent_advice_when_ai_is_off(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s"); monkeypatch.setenv("AI_MODEL", "m"); monkeypatch.setenv("MEDIGUARD_AI", "off")
    post = lambda a: TestClient(app).post("/assist", json={"scans": [{"verdict": "could_not_check", "findings": []}], "answers": a}, headers={"x-engine-secret": "s"})
    assert assist.steps() == [] and post([]).status_code == 503 and post(YES).json()["urgent_medical"]

def test_personal_details_never_reach_a_model():
    seen = []
    scan = {"ocrText": "Patient: Asha Rao\nMr. Ravi Kumar 98765 43210 a@b.co\n1234 5678 9012\nDr. Reddy's  B.No AB123 EXP 05/2027", "codes": ["(01)08901234567890(10)AB123"], "batch": "AB123"}
    assist.run([scan], [{"q": "Where?", "a": "my name is Asha, +91 9876543210"}], 1, chain=[("x", lambda s, u: seen.append(u))])
    for private in ("Asha", "Ravi", "43210", "9876543210", "a@b.co", "1234 5678 9012"): assert private not in seen[0]
    for kept in ("Dr. Reddy", "AB123", "05/2027", "08901234567890"): assert kept in seen[0]

def test_online_lookup_switch(monkeypatch):
    monkeypatch.setenv("MEDIGUARD_ONLINE_LOOKUP", "off")
    assert lookup.resolve("auto")[0] == "offline"

# Claim words may appear only in a sentence that denies the claim.
CLAIM = re.compile(r"\b(genuine|authentic|original|verified|safe)\b", re.I)
DENIES = re.compile(r"\b(not|no|never|cannot|can't)\b", re.I)
ALLOWED = ("Genuine packs can carry the same batch number",)

def claims(text):
    return [s for s in re.split(r"(?<=[.!?])\s+", text) if CLAIM.search(s) and not DENIES.search(s) and not s.startswith(ALLOWED)]

def user_texts():
    root = pathlib.Path(__file__).parents[3]
    for f in ("apps/web/src/i18n/types.ts", "apps/web/src/i18n/en.ts"):
        yield from re.findall(r'"((?:[^"\\\n]|\\.)* (?:[^"\\\n]|\\.)*)"', (root / f).read_text(encoding="utf-8"))
    for name in ("main", "scan", "alerts", "lookup", "assist"):
        for n in ast.walk(ast.parse((root / "services/research-engine" / f"{name}.py").read_text(encoding="utf-8"))):
            if isinstance(n, ast.Constant) and isinstance(n.value, str) and " " in n.value and n.value != assist.SYSTEM and "\\b" not in n.value and not (n.value.startswith('"""') or "\n" in n.value):
                yield n.value

def test_no_claim_words_in_user_text():
    assert claims("This medicine is genuine.") and not claims("This cannot prove a medicine is genuine.")
    texts = list(user_texts())
    assert len(texts) > 100
    assert [c for t in texts for c in claims(t)] == []
