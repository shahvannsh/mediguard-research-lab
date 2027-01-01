# Privacy policy and terms: outline for a lawyer (NOT legal text)

## What the app actually does with data (facts from the code, as of this review)
- **Account:** email address and password handled by Supabase. Session kept in the browser.
- **Photos:** resized in the browser, sent to the checking service, processed in memory, not saved. Metadata such as location is dropped. The live camera view never leaves the device.
- **Text from photos and answers to follow-up questions:** used by the AI helper only if the user presses the AI button. It goes to the configured local model first, and to Anthropic if that fails and a key is set (never for an offline check). Photos are never sent to it.
- **Usage counters:** per user, per day (scans, AI requests, searches).
- **Audit log:** records project and file events with the user ID.
- **Research tools (off in a public build):** projects, files, papers, experiments, manuscripts. Private to each user.
- **Export and deletion:** available in Account. Deletion removes projects, files and the sign-in account.

## To decide and write
1. Who is the data controller, and what contact and grievance-officer details are required?
2. How long are audit logs and usage counters kept? What happens to them when an account is deleted?
3. Which countries hold the data (database region, AI provider, hosting)?
4. Consent wording for the AI step, and whether it needs to be recorded.
5. Whether users under 18 may sign up.
6. Cookies and browser storage notice (sign-in session).
7. Third parties to name: Supabase, Cloudflare, the AI provider, the container host, Turnstile.
8. Breach notification process.

## Terms of use points
- Information only, not medical advice; cannot prove a medicine is genuine or safe.
- Not an official CDSCO or WHO service; data may contain errors and covers reported batches only.
- Acceptable use (no automated scraping, no uploading unlawful content).
- Limits of liability, governing law, how to contact you, how terms change.
- Seek legal advice on whether health-information or medical-software rules apply.
