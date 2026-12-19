# CDSCO alert data
`alerts.jsonl` is empty until someone loads it. Put reviewed rows in a CSV and run: python import_alerts.py rows.csv (it rejects rows without an official CDSCO source URL). Official lists: https://cdsco.gov.in/opencms/opencms/en/Notifications/Alerts/
The monthly PDFs wrap batch numbers across lines and add notes inside cells, so parsing them automatically is unreliable.
Add rows by hand from the PDF, or write a parser and have a person review every row.
Record: {"product":"...","batch":"...","manufacturer":"...","kind":"spurious"|"nsq","month":"YYYY-MM","source":"<PDF URL>"}
Never add rows from news sites or social media. Update monthly: stale data makes "no match" less meaningful.
