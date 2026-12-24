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

# Layout seen on a real pack: values come BEFORE their labels, so label-based reading finds nothing.
OCR_VALUES_FIRST = "P525800530 33\nSN:\nABCD1234EFGH56\n203265\nLot:\n10/2030\nEXP:"  # fixture with invented values
CODE_OK = "(01)00012345678905(21)ABCD1234EFGH56(10)203265(17)301031"

def test_batch_in_code_is_confirmed_by_printed_text_even_without_labels():
    r = assess(CODE_OK, None, None, TODAY, OCR_VALUES_FIRST)
    texts = " ".join(f["text"] for f in r["findings"])
    assert "203265) also appears in the printed text" in texts and "10/2030) also appears" in texts
    assert r["verdict"] == "no_warning_signs_found"

def test_expired_code_still_warns_and_chance_matches_do_not_count():
    assert assess(CODE_OK.replace("301031", "221031"), None, None, TODAY, OCR_VALUES_FIRST.replace("10/2030", "10/2022"))["verdict"] == "warning_signs"
    assert assess("(01)00012345678905(10)AB1(17)301031", None, None, TODAY, "xx AB1 xx")["verdict"] == "could_not_check"  # 3-character batch: too easy to match by chance
    assert assess(CODE_OK, None, None, TODAY, "nothing useful printed here")["verdict"] == "could_not_check"
