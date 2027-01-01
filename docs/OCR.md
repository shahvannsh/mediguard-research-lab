# The photo reader

**What it does.** Reads the batch number and expiry date from a pack photo. It reads the photo as it is, and only if something is missing it tries an enhanced version (even lighting, sharper print), then a light-on-dark version, then a larger copy. Each reading votes; a value needs more votes than any rival, and a tie gives nothing rather than a guess. A QR code's batch found in the text also lets it stop early.

**What it cannot do.** Read what is not in the photo. Heavily compressed, tiny or badly blurred photos still fail (they did in the tests too).

## Evidence (drawn labels only)
`python services/research-engine/bench_ocr.py` makes fictional packs with harsh problems and compares the old approach with this one. On 52 photos (13 problem types, 4 each) on 28 December 2026: old approach 41 batch numbers and 40 expiry dates correct; new approach 48 and 48. Neither ever returned a wrong value; the rest were misses. Big gains were on blurry photos (1 of 4 to 4 of 4) and photos with several problems at once (0 of 4 to 4 of 4). Average time was 1.3 s against 1.4 s. These are drawn labels. **Real packs may behave differently:** keep running `eval_photos.py` on real photos.

## Bigger model (optional, not measured here)
The reader comes in tiny, small (bundled, the default) and medium. Medium downloads once from ModelScope the first time it is used, which my test machine could not reach.
```
$env:OCR_MODEL="medium"        # or put OCR_MODEL=medium in services\research-engine\.env
python bench_ocr.py            # compare it with small on your machine
```
If the download fails, the app keeps working with the small model and the scan result says which model was used. Only keep medium if the benchmark and your real packs show a gain: it is slower and uses more memory.

## Reading confidence
Each scan result now includes which model and passes were used and a confidence for the batch and expiry (0 to 1). The scan summary (Phase 4) will use this to say how sure the reading was.
