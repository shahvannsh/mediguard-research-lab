import os, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import envfile

def test_reads_values_and_never_overrides_the_window(tmp_path, monkeypatch):
    f = tmp_path / ".env"
    f.write_text("# comment\n\nENGINE_SECRET = abc123\nAI_MODEL=\"quoted model\"\nEMPTY=\nALREADY=from-file\nno equals sign\n", encoding="utf-8")
    for k in ("ENGINE_SECRET", "AI_MODEL", "EMPTY"): monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("ALREADY", "from-window")
    assert envfile.load(f) == 2
    assert os.environ["ENGINE_SECRET"] == "abc123" and os.environ["AI_MODEL"] == "quoted model"
    assert "EMPTY" not in os.environ and os.environ["ALREADY"] == "from-window"
    for k in ("ENGINE_SECRET", "AI_MODEL"): monkeypatch.delenv(k, raising=False)

def test_missing_file_is_fine(tmp_path):
    assert envfile.load(tmp_path / "nope.env") == 0
