# Phase 0 report (2026-12-07)

## Inventory
Handoff docs, config/.env.example, empty git repo (no commits; remote shahvannsh/mediguard-research-lab). No application code. Private: dataset xlsx, manuscript docx, chat screenshot (names + reading links).
HANDOFF section 0 cited this file before it existed.

## Dataset (verified)
1 sheet, 300x12, 150/150, no missing or duplicate rows, no images or image paths. Image_ID and Batch_No (prefix), Manufacturer, Expiry_Date, Barcode, QR_Status, Package_Color, OCR_Text_Match, Blockchain_Verified each separate the label perfectly. Tablet_Shape constant. Unusable as research evidence.

## Manuscript (verified from text)
Section 7 is headed "Simulated" yet reports 96.1% accuracy etc. on 5,000 images; no supporting data supplied. Title differs from handoff title. Ledger is "Fabric / Ethereum" (undecided). No limitations, ethics or data-availability sections. Novelty claim ("no existing system") unsupported. Ref 14 is a homepage; ref 15 URL is broken. References NOT checked against Crossref/OpenAlex.
The screenshot lists a ResearchGate link titled like "MedGuardAI ... Blockchain Based Fake Medicine Detection" (not opened): check for prior work and name clash.

## Paper Orchestra (commit 290527d)
Apache-2.0 LICENSE; no NOTICE file. CLI. Inputs: idea markdown, experimental log, LaTeX template dir with guidelines. Output: LaTeX/PDF. Needs pdflatex + bibtex and Gemini or OpenAI keys. Templates: CVPR, ICLR (no Springer). Retries 3 times; a rerun deletes the LaTeX dir and PDF; no resume seen.
Risks: utils/paper_banana_utils.py exec()s model-written code; utils/scholar_utils.py prints the Semantic Scholar API key to stdout.
PyMuPDF: AGPL-3.0 or commercial (package metadata). pymupdf4llm and pymupdf-layout: no license in metadata; Artifex-related web sources say AGPL/commercial. Pipeline not executed.

## Threats
Cross-tenant access, malicious uploads/parser bombs, prompt injection from papers, model-code execution, key leakage in logs, SSRF, LLM cost abuse.

## Architecture (proposed)
Browser -> Worker/Hono -> Postgres, R2, Queue -> FastAPI engine (Cloud Run); Paper Orchestra in its own sandboxed job with no DB or R2 credentials and plotting off.
