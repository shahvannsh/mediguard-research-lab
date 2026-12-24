import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import assist, eval_assist

GOOD = {"meaning": ["This pack is expired."], "issues": [], "advice": ["Do not use it."], "questions": [], "escalate": True, "urgent_medical": False}

def test_each_rejection_has_a_plain_reason():
    reasons = {
        "Sure! Here is my answer.": "not JSON",
        '{"meaning": ["x",}': "not valid JSON",
        json.dumps(dict(GOOD, meaning=[])): "no usable 'meaning'",
        json.dumps(dict(GOOD, issues=[{"category": "scary", "text": "Bad."}])): "unknown category",
        json.dumps(dict(GOOD, meaning=["This looks real."])): "forbidden wording",
    }
    for raw, expected in reasons.items():
        out, why = assist.check(raw, 1)
        assert out is None and expected in why, (raw, why)
    assert assist.check(json.dumps(GOOD), 1)[1] == ""

def test_eval_tool_shows_reason_and_reply_and_connection_errors():
    rows = eval_assist.run_all(call=lambda s, u: "I am a tiny model and I ramble.")
    assert all(not r["passed_rules"] and "not JSON" in r["reason"] and "ramble" in r["reply"] for r in rows)
    def down(s, u): raise ConnectionError("connection refused")
    assert "model call failed" in eval_assist.run_all(call=down)[0]["reason"]
