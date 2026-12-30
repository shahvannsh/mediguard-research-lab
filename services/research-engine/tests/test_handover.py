import pathlib, re, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools"))
import make_handover

def test_handover_is_complete_and_leaks_no_secrets():
    text = make_handover.build()
    for needle in ["Paste this to resume", "Current phase", "Rules that must never be broken", "## Commands", "## Endpoints", "POST /scan", "Database migrations", "011_lock_data_api.sql"]:
        assert needle in text, needle
    assert not re.search(r"sk-ant-|eyJ[A-Za-z0-9_-]{20,}|postgres(ql)?://[^\s:]+:[^\s@]+@", text)       # no keys, tokens or database passwords
    src = pathlib.Path(make_handover.__file__).read_text(encoding="utf-8")
    assert ".dev.vars\"" not in src.replace(".dev.vars.example", "") and "research-engine/.env\"" not in src.replace(".env.example", "")   # never opens the real settings files
