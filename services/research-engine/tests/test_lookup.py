import json, pathlib, sys, time
from datetime import date
sys.path.insert(0, str(pathlib.Path(__file__).parents[1]))
import pytest
from fastapi.testclient import TestClient
import lookup, main, medicine

# ---- SYNTHETIC answers shaped like the public services' documented formats; not real alerts ----
def cdsco(rows, total=None): return json.dumps({"iTotalDisplayRecords": total or len(rows), "iTotalRecords": total or len(rows), "aaData": rows})
NSQ = [{"str_product_name": "Fixture Tablets IP 500 mg", "str_brand_name": "ZEDROL", "str_batch_no": "LV123", "str_manufactured_by": "Fictional Pharma, Example Town", "dt_reporting_month_year": "Dec-2026"}]
SPUR = [{"product_name_from_dtl": "Other Syrup", "str_brand_name": "NA", "str_batch_no": "SP999", "str_manufactured_by": "Maker Ltd", "dt_reporting_month_year": "Dec-2026"}]
RX_TERM = json.dumps({"approximateGroup": {"candidate": [{"rxcui": "161", "score": "92", "rank": "1"}, {"rxcui": "999", "score": "40", "rank": "2"}]}})
RX_PROPS = json.dumps({"properties": {"rxcui": "161", "name": "Acetaminophen", "tty": "IN"}})

def network(routes, log):
    def fake(url, timeout):
        log.append(url)
        for part, body in routes.items():
            if part in url: return (200, body.encode()) if body is not None else (503, b"")
        return 404, b""
    return fake

# ---- mode rules ----
def test_server_setting_beats_user_choice_and_user_can_choose_offline(monkeypatch):
    assert lookup.resolve("") == ("auto", "") and lookup.resolve("offline")[0] == "offline"
    monkeypatch.setenv("MEDIGUARD_MODE", "offline")
    assert lookup.resolve("auto")[0] == "offline"          # a user cannot switch the internet on

# ---- safety of the fetcher ----
def test_only_allow_listed_https_addresses(monkeypatch):
    log = []; monkeypatch.setattr(lookup, "get", network({"": "x"}, log))
    for bad in ("http://rxnav.nlm.nih.gov/x", "https://evil.example.test/x", "https://rxnav.nlm.nih.gov.evil.test/x", "file:///etc/passwd"):
        with pytest.raises(lookup.Unavailable): lookup.fetch(bad, 60)
    assert log == []                                        # nothing left the machine

def test_cache_avoids_repeat_calls_and_old_copy_is_used_when_the_network_fails(monkeypatch):
    log = []; monkeypatch.setattr(lookup, "get", network({"approximateTerm": RX_TERM}, log))
    url = lookup.RX + "approximateTerm.json?term=x"
    assert lookup.fetch(url, 3600)[0] == RX_TERM and lookup.fetch(url, 3600)[0] == RX_TERM and len(log) == 1
    monkeypatch.setattr(lookup, "get", network({"approximateTerm": None}, log))                 # the service is down
    text, age = lookup.fetch(url, ttl=0)                                                        # expired, but better than nothing
    assert text == RX_TERM

def test_oversized_and_failed_answers_are_refused(monkeypatch):
    monkeypatch.setattr(lookup, "get", lambda u, t: (200, b"x" * (lookup.MAX_BYTES + 1)))
    with pytest.raises(lookup.Unavailable): lookup.fetch(lookup.RX + "a", 60)
    def boom(u, t): raise TimeoutError("slow")
    monkeypatch.setattr(lookup, "get", boom)
    with pytest.raises(lookup.Unavailable): lookup.fetch(lookup.RX + "b", 60)

# ---- live CDSCO lists ----
def test_live_refresh_builds_records_the_checker_can_match(monkeypatch):
    log = []; monkeypatch.setattr(lookup, "get", network({"filteredNsqDrugTable": cdsco(NSQ), "filteredSpuriousDrugTable": cdsco(SPUR)}, log))
    st = lookup.live.refresh(months=1, today=date(2026, 12, 29))
    assert st["ok"] and st["months"] == ["2026-12"] and st["entries"] == 2
    assert any("month=Dec-2026" in u and "tab=nsq" in u for u in log)
    recs = lookup.combined([], "auto")
    import alerts
    findings, hit = alerts.check(recs, "lv-123", "ZEDROL 500 mg")
    assert hit and "CDSCO alert" in findings[0]["text"]       # a live-only record warns like a saved one
    assert lookup.combined([], "offline") == []               # offline never sees live data

def test_incomplete_or_failed_refresh_keeps_the_previous_data(monkeypatch):
    log = []; monkeypatch.setattr(lookup, "get", network({"filteredNsqDrugTable": cdsco(NSQ), "filteredSpuriousDrugTable": cdsco([])}, log))
    lookup.live.refresh(months=1, today=date(2026, 12, 29)); before = len(lookup.live.snapshot()[0])
    monkeypatch.setattr(lookup, "get", network({"filteredNsqDrugTable": cdsco(NSQ, total=99), "filteredSpuriousDrugTable": None}, log))   # row count does not match: half a list
    import shutil; shutil.rmtree(lookup.cache_dir()); 
    st = lookup.live.refresh(months=1, today=date(2026, 12, 29))
    assert not st["ok"] and len(lookup.live.snapshot()[0]) == before and st["error"]

# ---- medicine names ----
def test_finds_names_and_strengths_and_skips_private_lines():
    c = medicine.candidates("PARACETAMOL TABLETS IP 500 mg\nMRP Rs. 20 per strip of 10 tablets\nPatient name: Asha Rao Tablets 5 mg")
    assert [x["query"] for x in c] == ["PARACETAMOL 500 mg"] and medicine.strengths("500 mg and 0.5 %") == ["500 mg", "0.5 %"]
    for bad in ("call 9876543210 now", "name@example.com", "Patient Asha", "x" * 61, "<script>"): assert medicine.safe_query(bad) is None
    assert medicine.safe_query("paracetamol 500 mg") == "paracetamol 500 mg"

def test_identification_sends_only_a_name_and_ignores_weak_matches(monkeypatch):
    log = []; monkeypatch.setattr(lookup, "get", network({"approximateTerm": RX_TERM, "properties.json": RX_PROPS}, log))
    got = lookup.identify([{"query": "paracetamol 500 mg"}])
    assert got["name"] == "Acetaminophen" and got["rxcui"] == "161"
    assert all("AB123" not in u and "photo" not in u for u in log) and "term=paracetamol+500+mg" in log[0]
    weak = json.dumps({"approximateGroup": {"candidate": [{"rxcui": "5", "score": "55"}]}})
    monkeypatch.setattr(lookup, "get", network({"approximateTerm": weak}, []))
    assert lookup.identify([{"query": "zzzz 10 mg"}]) is None

# ---- the scan route ----
def fake_reading(monkeypatch, text="FIXTURE TABLETS IP 500 mg\nB.No: LV123\nEXP: 12/2030"):
    monkeypatch.setattr(main, "_read_image_full", lambda data: {"codes": [], "size": (900, 450), "reading": {
        "text": text, "batch": "LV123", "expiry": date(2030, 12, 31), "conf": {"batch": 0.9, "expiry": 0.9}, "votes": {}, "passes": ["original"]}})

def scan(mode=""):
    return TestClient(main.app).post("/scan" + (f"?mode={mode}" if mode else ""), content=b"x", headers={"x-engine-secret": "s"})

def test_offline_scan_contacts_nobody(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s"); fake_reading(monkeypatch)            # conftest makes any network call fail the test
    body = scan("offline").json()
    assert body["lookup"]["mode"] == "offline" and {s["id"]: s["status"] for s in body["lookup"]["sources"]}["rxnorm"] == "skipped"
    assert scan("sideways").status_code == 422

def test_online_scan_uses_live_alerts_and_names_but_never_changes_the_verdict_for_a_name(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s"); fake_reading(monkeypatch); log = []
    monkeypatch.setattr(lookup, "get", network({"filteredNsqDrugTable": cdsco(NSQ), "filteredSpuriousDrugTable": cdsco([]), "approximateTerm": RX_TERM, "properties.json": RX_PROPS}, log))
    lookup.live.refresh(months=1, today=date(2026, 12, 29))
    body = scan().json()
    assert body["lookup"]["mode"] == "online" and body["lookup"]["medicine"]["possibleMatch"]["name"] == "Acetaminophen"
    assert body["result"]["verdict"] == "warning_signs"                              # the live alert matched: same batch, and the product word FIXTURE is in the text
    texts = " ".join(f["text"] for f in body["result"]["findings"])
    assert "reference information only" in texts

def test_identification_alone_cannot_create_or_remove_a_warning(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s"); fake_reading(monkeypatch, "FIXTURE TABLETS IP 500 mg\nB.No: QQ777\nEXP: 12/2030")
    monkeypatch.setattr(lookup, "get", network({"approximateTerm": RX_TERM, "properties.json": RX_PROPS}, []))
    on = scan().json(); monkeypatch.setattr(lookup, "get", lambda u, t: (_ for _ in ()).throw(AssertionError("no network")))
    off = scan("offline").json()
    assert on["result"]["verdict"] == off["result"]["verdict"]

def test_online_failure_falls_back_to_offline_and_says_so(monkeypatch):
    monkeypatch.setenv("ENGINE_SECRET", "s"); fake_reading(monkeypatch)
    monkeypatch.setattr(lookup, "get", network({"": None}, []))                      # everything answers 503
    body = scan().json()
    assert body["lookup"]["mode"] == "offline_fallback" and body["result"]["verdict"] in ("could_not_check", "no_warning_signs_found", "warning_signs")
    assert any("Online lookup was not available" in f["text"] for f in body["result"]["findings"])
