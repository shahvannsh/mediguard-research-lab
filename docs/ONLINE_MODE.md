# Online and offline checks

Every scan is either **offline** (nothing outside the server is contacted) or **online** (two public sources may also be used). The result says which, and which sources answered.

## Who decides
- The user: the "Offline check only" switch on the scan screen (remembered on that device).
- The server owner: `MEDIGUARD_MODE=offline` in `services/research-engine/.env` forces every scan offline. Users cannot override it. Default is `auto`.

## What online adds
| Source | What it does | What leaves the server |
|---|---|---|
| CDSCO public alert lists (cdscoonline.gov.in) | The latest 3 months of the failed-quality and spurious lists are downloaded in the background (at start and every 6 hours; change with `LIVE_REFRESH_HOURS`) and kept. Scans match against them locally. | Nothing about the user: only the same list requests anyone's browser makes. **The batch number is never sent.** |
| RxNorm (US National Library of Medicine, rxnav.nlm.nih.gov) | Asked what the product name read from the pack is, to show a "possible match". Reference only: **it never changes the verdict.** | A short drug-name string such as "paracetamol 500 mg". Never the photo, batch or anything personal: strings that look like phone numbers, emails, names or addresses are refused. |

Answers are cached (24 h for names, 6 h for CDSCO lists). If a source cannot be reached, an older cached copy is used if there is one; otherwise the scan simply runs offline and says "Online lookup was not available".

## Rules built into the code (tests enforce them)
- Only two web addresses are allowed, only over https, with a size limit, a short timeout and a pause of at least 2 seconds between CDSCO requests.
- Offline mode makes no network call at all (the tests fail if any is attempted).
- Online information can add a line of information. It cannot create or remove a warning by itself. A match in the live CDSCO lists warns exactly like a match in the saved lists.

## Things to know
- **Where the server runs matters.** CDSCO's site did not answer from U.S. addresses in another project's tests. Run the Python service in India (or on your own computer) for live lists to work. Elsewhere it falls back to offline and says so.
- RxNorm knows medicines sold in the US. Indian brand names often will not match; generic names (like paracetamol) usually do. A missing match means nothing.
- RxNorm terms of use: at most 20 requests per second, cache results, do not use NLM's name or logo. The app does the first two and shows neither.
- The live-list reader is built from the public format documented by the collector project (github.com/s1d-labs/cdsco) and tested on made-up data shaped like it. **It has not been run against the live CDSCO site.** Check it once: run the Python service, then `POST /alerts/refresh` with your engine secret, and look at the returned status.
- Old months can change on CDSCO's site (states report late), which is why the last 3 months are re-fetched, not just the newest.
