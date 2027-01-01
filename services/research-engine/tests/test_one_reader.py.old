import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import main

def test_one_reader_serves_quick_and_careful_passes():
    assert main._engine() is main._engine()          # a second copy would load all models again in the middle of a scan
    src = (pathlib.Path(main.__file__)).read_text(encoding="utf-8")
    assert "use_cls=False" in src and "use_cls=True" in src
