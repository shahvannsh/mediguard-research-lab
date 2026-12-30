import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import pytest
import assist

@pytest.fixture(autouse=True)
def clean(monkeypatch):
    for k in ("AI_PROVIDER", "AI_MODEL", "ANTHROPIC_API_KEY"): monkeypatch.delenv(k, raising=False)

@pytest.mark.parametrize("name", ["ollama", "Ollama", " local ", "openai_compatible", "lmstudio"])
def test_local_provider_names_are_understood(name, monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", name)
    assert assist.provider() == "openai_compatible" and not assist.configured() and "AI_MODEL" in assist.problem()
    monkeypatch.setenv("AI_MODEL", "some-model"); assert assist.configured() and assist.problem() == ""

def test_unknown_provider_is_reported_not_ignored(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gpt-banana"); monkeypatch.setenv("ANTHROPIC_API_KEY", "k")
    assert assist.provider() is None and not assist.configured() and "not recognised" in assist.problem()

def test_default_needs_the_claude_key(monkeypatch):
    assert not assist.configured() and "ANTHROPIC_API_KEY" in assist.problem()
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k"); assert assist.configured()
