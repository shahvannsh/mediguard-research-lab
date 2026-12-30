import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import pytest
import lookup

@pytest.fixture(autouse=True)
def no_real_network_and_private_cache(monkeypatch, tmp_path):
    """No test may reach the internet or touch the real cache. A test that needs a lookup supplies its own fake."""
    def blocked(url, timeout):
        raise AssertionError(f"a test tried to reach the network: {url}")
    monkeypatch.setattr(lookup, "get", blocked)
    monkeypatch.setenv("MEDIGUARD_CACHE_DIR", str(tmp_path / "cache"))
    monkeypatch.delenv("MEDIGUARD_MODE", raising=False)
    monkeypatch.setattr(lookup, "live", lookup.Live())
    monkeypatch.setattr(lookup.time, "sleep", lambda s: None)      # the 2-second politeness pause is not needed in tests
