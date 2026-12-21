# CDSCO alert data
`alerts.jsonl` is empty until someone loads it. Put reviewed rows in a CSV and run: python import_alerts.py rows.csv (it rejects rows without an official CDSCO source URL). Official lists: https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/
The monthly PDFs wrap batch numbers across lines and add notes inside cells, so parsing them automatically is unreliable.
Add rows by hand from the PDF, or write a parser and have a person review every row.
Record: {"product":"...","batch":"...","manufacturer":"...","kind":"spurious"|"nsq","month":"YYYY-MM","source":"<PDF URL>"}
Never add rows from news sites or social media. Update monthly: stale data makes "no match" less meaningful.

## More sources
- `who_alerts_2021-2025_REVIEW.csv`: 8 rows from WHO Medical Product Alerts (falsified and substandard products). A DRAFT: every row has a review flag.
  Open the WHO page in the `source` column, confirm the batch, then clear the flag. Then run `python import_alerts.py` on the checked file.
  WHO says some falsified packs carry real batch numbers with a false expiry, so a match means "fake versions exist", not "this exact pack is fake".
- `demo_alerts.jsonl`: FICTIONAL records for testing the warning screen. They load only when MEDIGUARD_DEMO_ALERTS=1 and are marked as demonstration data. Never use them for real users.
- `make_synthetic_set.py`: handmade fictional labels with known answers, for measuring the reader (see eval_photos.py).

## Large CDSCO dataset (recommended)
The project github.com/s1d-labs/cdsco holds CDSCO's alert records as structured files (data/nsq and data/spurious: 7,279 NSQ and 50 spurious rows when checked, 2019 to 2026, each with a cdscoonline.gov.in source address).
It has NO license file and is a third-party copy, so this repository does not include its data. Download it yourself and check its terms, then run:
    python import_cdsco_jsonl.py path/to/cdsco/data --from 2024-01
Tested on the real data (4,974 usable records from 2024-01 to 2026-10). A cross-check of 58 rows parsed independently from the June 2025 PDF found 56 of those batch numbers in this data, including all 46 rows I had no doubts about.
Spot-check rows against https://cdscoonline.gov.in/CDSCO/viewPublicNSQDrug and re-import monthly. This replaces data/alerts.jsonl.
