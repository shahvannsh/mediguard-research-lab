import pathlib, sys
from datetime import date
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
from scan import assess, gtin_ok, parse_gs1

TODAY = date(2026, 12, 19)
G = "(01)00012345678905(10)AB123(17)271200"  # synthetic example; GTIN check digit is valid

def test_gtin_check_digit():
    assert gtin_ok("00012345678905") and not gtin_ok("00012345678906")

def test_parses_bracketed_and_raw_gs1():
    assert parse_gs1(G)["batch"] == "AB123"
    assert parse_gs1("0100012345678905" + "10AB123\x1d17271200")["expiry"] == "271200"
    assert parse_gs1("not a gs1 code") is None

def test_consistent_scan_is_never_called_genuine():
    r = assess(G, "ab-123", date(2027, 12, 31), TODAY)
    assert r["verdict"] == "no_warning_signs_found" and "genuine" not in r["verdict"]
    assert "cannot prove" in r["advice"]

def test_mismatch_and_expiry_are_warnings():
    assert assess(G, "ZZ999", date(2027, 12, 31), TODAY)["verdict"] == "warning_signs"
    assert assess(G, "AB123", date(2027, 6, 30), TODAY)["verdict"] == "warning_signs"
    assert assess(G, "AB123", date(2026, 1, 31), TODAY)["verdict"] == "warning_signs"
    assert assess("(01)00012345678906(10)AB123", "AB123", None, TODAY)["verdict"] == "warning_signs"

def test_missing_or_unknown_code_is_not_a_warning():
    assert assess(None, None, None, TODAY)["verdict"] == "could_not_check"
    assert assess("https://example.test/x", "AB123", date(2027, 1, 31), TODAY)["verdict"] != "warning_signs"

def test_no_code_means_could_not_check_even_with_in_date_expiry():
    r = assess(None, "AB123", date(2027, 12, 31), TODAY)
    assert r["verdict"] == "could_not_check"
    assert assess(None, "AB123", date(2026, 1, 31), TODAY)["verdict"] == "warning_signs"  # expired still warns
    assert assess(G, None, None, TODAY)["verdict"] == "could_not_check"  # code read, nothing printed to compare
