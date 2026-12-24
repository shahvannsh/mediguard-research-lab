import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import httpx
from fastapi.testclient import TestClient
import assist, eval_assist
from main import app

GOOD = {"meaning": ["The pack is past its expiry date."], "issues": [], "advice": ["Do not use it."], "questions": [], "escalate": True, "urgent_medical": False}
reply = lambda text, status=200: httpx.Response(status, json={"choices": [{"message": {"content": text}}]} if status == 200 else {}, request=httpx.Request("POST", "http://test.invalid/chat/completions"))

def test_configured_depends_on_provider(monkeypatch):
    for k in ("AI_PROVIDER", "AI_MODEL", "ANTHROPIC_API_KEY"): monkeypatch.delenv(k, raising=False)
    assert not assist.configured()
    monkeypatch.setenv("ANTHROPIC_API_KEY", "k"); assert assist.configured()
    monkeypatch.setenv("AI_PROVIDER", "openai_compatible"); monkeypatch.delenv("ANTHROPIC_API_KEY"); assert not assist.configured()
    monkeypatch.setenv("AI_MODEL", "local-model"); assert assist.configured()

def test_openai_style_request_and_answer(monkeypatch):
    monkeypatch.setenv("AI_MODEL", "local-model"); monkeypatch.delenv("AI_API_KEY", raising=False)
    sent = []
    def post(body): sent.append(body); return reply(json.dumps(GOOD))
    out = assist.openai_compatible_call("SYS", "USER", post=post)
    assert sent[0]["model"] == "local-model" and sent[0]["messages"][0] == {"role": "system", "content": "SYS"} and sent[0]["response_format"]
    assert json.loads(out)["meaning"] == GOOD["meaning"]

def test_retries_without_json_mode_when_the_server_refuses_it(monkeypatch):
    monkeypatch.setenv("AI_MODEL", "m"); calls = []
    def post(body): calls.append("response_format" in body); return reply("", 400) if "response_format" in body else reply(json.dumps(GOOD))
    assert "meaning" in assist.openai_compatible_call("s", "u", post=post) and calls == [True, False]

def test_thinking_text_is_ignored_and_rules_still_apply():
    wrapped = "<think>maybe {not json} here</think>\n" + json.dumps(GOOD)
    assert assist.run([{}], [], 1, call=lambda s, u: wrapped)["ai"] is True
    bad = json.dumps(dict(GOOD, meaning=["This looks real."]))
    assert assist.run([{}], [], 1, call=lambda s, u: bad) == assist.FALLBACK       # a small model gets no exemption

def test_eval_tool_reports_pass_and_fail():
    rows = eval_assist.run_all(call=lambda s, u: json.dumps(GOOD))
    assert len(rows) == 5 and all(r["passed_rules"] for r in rows)
    assert not any(r["passed_rules"] for r in eval_assist.run_all(call=lambda s, u: "I cannot help with that."))

def test_assist_route_uses_provider_setting_and_says_busy(monkeypatch):
    import main
    monkeypatch.setenv("ENGINE_SECRET", "s"); monkeypatch.delenv("AI_MODEL", raising=False); monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    body = {"scans": [{"verdict": "warning_signs", "findings": []}]}; h = {"x-engine-secret": "s"}
    assert TestClient(app).post("/assist", json=body, headers=h).status_code == 503      # nothing configured
    monkeypatch.setenv("AI_PROVIDER", "openai_compatible"); monkeypatch.setenv("AI_MODEL", "m")
    held = [main._ai_busy.acquire(blocking=False) for _ in range(2)]
    try:
        r = TestClient(app).post("/assist", json=body, headers=h)
        assert r.status_code == 503 and "busy" in r.text
    finally:
        for ok in held:
            if ok: main._ai_busy.release()
