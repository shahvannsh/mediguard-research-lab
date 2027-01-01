"""Ollama first, Claude second. Stand-ins only: no model and no network is used."""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import pytest
from fastapi.testclient import TestClient
import assist, eval_assist
from main import app

GOOD = json.dumps({"meaning": ["The pack is past its expiry date."], "issues": [], "advice": ["Do not use it."], "questions": [], "escalate": True, "urgent_medical": False})
BAD = json.dumps({"meaning": ["This looks genuine."]})
SCAN = {"verdict": "warning_signs", "findings": []}

@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k in ("AI_PROVIDER", "AI_MODEL", "ANTHROPIC_API_KEY", "AI_BASE_URL", "MEDIGUARD_MODE"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("AI_MODEL", "local"); monkeypatch.setenv("ANTHROPIC_API_KEY", "k")

def models(monkeypatch, ollama, claude=GOOD):
    """Replaces both models with stand-ins and records which were asked."""
    asked = []
    def stand_in(name, reply):
        def call(system, user):
            asked.append(name)
            if isinstance(reply, Exception): raise reply
            return reply
        return call
    monkeypatch.setattr(assist, "openai_compatible_call", stand_in("ollama", ollama))
    monkeypatch.setattr(assist, "anthropic_call", stand_in("claude", claude))
    return asked

def test_ollama_answers_and_claude_is_not_asked(monkeypatch):
    asked = models(monkeypatch, GOOD)
    assert assist.run([SCAN], [], 1)["answeredBy"] == "ollama" and asked == ["ollama"]

@pytest.mark.parametrize("failure", [ConnectionError("refused"), TimeoutError(), BAD, "not json", ""])
def test_claude_takes_over_when_ollama_fails_or_breaks_a_rule(monkeypatch, failure):
    asked = models(monkeypatch, failure)
    assert assist.run([SCAN], [], 1)["answeredBy"] == "claude" and asked == ["ollama", "claude"]

def test_claude_gets_the_same_rules(monkeypatch):
    models(monkeypatch, BAD, BAD)
    assert assist.run([SCAN], [], 1) == assist.FALLBACK and assist.FALLBACK["answeredBy"] is None

def test_no_key_means_claude_is_never_asked(monkeypatch):
    asked = models(monkeypatch, BAD); monkeypatch.delenv("ANTHROPIC_API_KEY")
    assert assist.run([SCAN], [], 1) == assist.FALLBACK and asked == ["ollama"]

def test_claude_only_setting_and_key_without_ollama_model(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "anthropic"); assert [n for n, _ in assist.steps()] == ["claude"]
    monkeypatch.delenv("AI_PROVIDER"); monkeypatch.delenv("AI_MODEL"); assert [n for n, _ in assist.steps()] == ["claude"]

@pytest.mark.parametrize("how", ["person", "server"])
def test_offline_never_reaches_another_computer(monkeypatch, how):
    asked = models(monkeypatch, BAD)
    if how == "server": monkeypatch.setenv("MEDIGUARD_MODE", "offline")
    assert assist.run([SCAN], [], 1, offline=how == "person") == assist.FALLBACK and asked == ["ollama"]
    monkeypatch.setenv("AI_BASE_URL", "http://192.0.2.5:11434/v1")
    assert assist.run([SCAN], [], 1, offline=how == "person") == assist.FALLBACK and asked == ["ollama"]

def test_route_passes_the_offline_choice(monkeypatch):
    asked = models(monkeypatch, BAD); monkeypatch.setenv("ENGINE_SECRET", "s")
    post = lambda body: TestClient(app).post("/assist", json=body, headers={"x-engine-secret": "s"}).json()
    assert post({"scans": [SCAN], "offline": True})["ai"] is False and asked == ["ollama"]
    assert post({"scans": [SCAN]})["answeredBy"] == "claude"

def test_measuring_tool_reports_each_model_separately(monkeypatch, capsys):
    models(monkeypatch, BAD)
    eval_assist.main()
    out = capsys.readouterr().out
    assert "ollama: 0 of 5" in out and "claude: 5 of 5" in out
