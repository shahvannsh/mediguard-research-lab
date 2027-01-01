# Prompt for Google Antigravity: MediGuard front end

How to use: open the project folder (`mediguard-research-lab`) in Antigravity, open the Agent Manager, start a New Task, and paste everything below the line. Review the plan it produces before pressing Proceed.

---

## Context
MediGuard is a consumer web app for people in India (many on mid-range phones, some with low literacy). A user photographs a medicine pack. The app reads the batch number, expiry date and QR code, compares them with each other and with official regulator alert lists, and shows what it found and what it could not check. An optional AI helper explains the result in plain bullets. It is a medical-safety product: **it must never say a medicine is genuine, authentic, original, verified or safe.** Photos cannot prove that.

Front end: `apps/web`. React 19, TypeScript 7, Vite 8, Tailwind CSS v4 (utility classes plus the CSS variables in `src/style.css`), Vitest, oxlint with accessibility rules. There is no router: `src/main.tsx` switches screens with a `view` state and has a signed-out Landing and a signed-in shell. Screens: `Landing`, `About`, `Dashboard`, `Scan` (photo flow, result, AI helper, help panel), `LiveScan` (camera), `Data`, `Consent` (approval page for connected AI apps, route `/oauth/consent`), `Account`, and research tools (`Projects`, `Files`, `Search`, `Saved`, `Experiments`, `Manuscript`) that are hidden unless `VITE_RESEARCH_TOOLS=1`. Brand: shield-and-capsule logo (`src/Logo.tsx`, `public/favicon.svg`), teal-to-emerald gradient, navy dark mode, tokens `--bg --panel --ink --muted --line --accent --accent2 --on --bad`.

## Goal
Make the front end look and feel like a polished, trustworthy health product, mobile first, without changing what it says or does about safety. The **result screen is the product**; spend most effort there.

1. **Result screen.** One clear verdict banner with an icon AND words (never colour alone). Directly under it: "What to do now" in 2 to 3 short lines. Then the findings, warnings first. Technical detail (what was read, timings, raw text) collapsed. The AI helper and the "Not happy with this result? Get help" panel stay, easy to find, with the same content.
2. **Scan flow.** Clear steps: choose how (live camera or photo) → preview with hints → checking → result. While checking (it takes 5 to 25 seconds) show progress, elapsed seconds and a calm message such as "Reading the photo. The first check can take up to half a minute." Allow cancelling. Good empty, error, busy ("The checker is busy") and camera-permission-denied states.
3. **Mobile first.** Design for 360 px wide first. Tap targets at least 44 px, body text at least 16 px, no horizontal scrolling (tables scroll inside their own container), thumb-reachable main actions.
4. **Plain language.** Short sentences, everyday words, no jargon (no GS1, GTIN, OCR, NSQ). Icons beside words.
5. **Consistency.** Replace ad-hoc classes with a small set of shared components (Button, Card, Banner, Field, Badge, Spinner). Keep Tailwind v4. Light and dark mode both polished, contrast WCAG 2.2 AA.
6. **Language readiness.** Move user-facing text into one dictionary keyed by id, with a language switcher scaffold. Populate English only. Do NOT machine-translate the safety wording into Hindi or Marathi: leave those keys empty with a TODO for native-speaker and pharmacist review.
7. **Trust cues** without overclaiming: "Photos are checked and not saved", where alert data comes from (link to Our data), "Not an official CDSCO or WHO service".
8. Optional if time allows: installable app basics (manifest and icons). No service worker that caches API responses or photos.

## Hard constraints
- Touch **only `apps/web`** (plus `docs/` notes). Do not change `apps/api`, `services/`, `db/`, `deploy/`.
- **Keep the data contracts.** Always call the API through `apiUrl()` in `src/api.ts` with the Bearer token.
  - `POST /scan` (raw JPEG body) returns `{ imageSize, fromCode: {gtin,batch,expiry} | null, codes[], read: {batch,expiry}, ocrText, result: { verdict, findings: [{level, text}], advice }, readMs }`. `verdict` is one of `warning_signs`, `no_warning_signs_found`, `could_not_check`.
  - `POST /assist` takes `{ round, answers: [{q,a}], scans: [{verdict, findings, batch, expiry, ocrText, codes}] }` and returns `{ meaning[], issues: [{category,text}], advice[], questions[], escalate, urgent_medical, ai }`.
  - Also used: `GET /dashboard`, `GET /data/summary`, `GET /data/search`, `GET /account/export`, `DELETE /account?confirm=DELETE`.
- **Do not reword safety text** (verdict headlines, findings, advice, disclaimers, the help panel and its eSanjeevani link and 112 line, the AI consent line) unless this prompt says so. You may restructure how it is laid out. Never add words like genuine, authentic, original, verified, safe, passed, legit, trusted result. Warnings must never look less important than reassuring text, and "No warning signs found" must keep its "(this does not prove the medicine is genuine)" wording.
- If something is unclear, choose the more cautious wording or design and list it in your summary.
- Privacy and security: no analytics, trackers, CDN scripts or CDN fonts (self-host any font, with its licence noted). No secrets in code. Keep the camera and live reader working; `tesseract.js` stays lazily loaded. Do not use `dangerouslySetInnerHTML`. External links only for the existing, listed sites, with `rel="noreferrer"`.
- Performance: the initial JavaScript is now about 116 kB gzipped. Do not exceed 130 kB.
- Do not add a dependency without a reason written in the plan. Prefer none.

## Dev-only mock mode (so you can test in the browser without keys)
The app needs a Supabase sign-in you do not have. Add a mock mode that is active **only** when `import.meta.env.DEV && import.meta.env.VITE_MOCK === "1"`: a fake signed-in session and fixture responses for every endpoint above, including all three verdicts, an AI helper answer, a rejected AI answer, a busy checker, a slow scan, a failed scan, a camera denied case, an empty alert dataset and a loaded one. It must be removed from production builds: put the marker string `__MEDIGUARD_MOCK__` in the mock code, and add a check that fails if `dist/` contains it after `npm run build`.

## Process
1. **Plan first.** Read `README.md`, `docs/VERIFICATION.md`, `docs/MCP.md` and every file in `apps/web/src`. Produce an implementation plan artifact: screens to change, shared components, the text dictionary layout, the mock mode, test plan. **Stop and wait for my approval.**
2. Implement in small steps, one screen at a time, keeping the app working after each step.
3. Add Vitest tests for pure logic you add or change (dictionary lookups, verdict-to-banner mapping, any formatting helpers).

## Verification (definition of done)
All of these pass: `npm run typecheck`, `npm run lint -w apps/web`, `npm test -w apps/web`, `npm run build`, plus the mock-not-in-dist check.
In the built-in browser, in mock mode, capture screenshots for **light and dark** at **360×800, 768×1024 and 1280×800** of: landing, sign-in, dashboard, check (empty), photo preview with hints, checking in progress, each of the three results, AI helper (answer, rejected answer, busy), help panel open, live-scan permission denied, Our data (with and without data), consent page, account. Walk the main flow using only the keyboard. Run an automated accessibility check (for example axe) on each screen and attach the results. Record a short browser recording of the whole scan flow.

## Deliverables
A summary artifact with: changed files, screenshots and the recording, test and lint output, bundle size before and after, anything you chose to be cautious about, and a plain list of **what you could not verify**. Do not claim a screen works unless you saw it work.
