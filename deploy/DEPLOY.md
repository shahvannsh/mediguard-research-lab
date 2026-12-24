# Deployment plan (nothing here has been run)

Three parts, three places. Do them in this order and test after each.

| Part | Suggested home | Why | Notes |
|---|---|---|---|
| Database and sign-in | Supabase (already used) | Already built for it | Use a paid plan before launch (free projects pause). Check the region: closer to users means faster. |
| API | Cloudflare Worker (`apps/api`) | Already written for it | `npx wrangler deploy` from apps/api |
| Web app | Cloudflare Pages (`apps/web`) | Static build | Build command `npm run build -w apps/web`, output `apps/web/dist` |
| Python service | A container host (for example Google Cloud Run, Fly.io or Render) | Needs 2 GB RAM and a few seconds of CPU per scan | Use the Dockerfile in services/research-engine. Costs and limits NOT checked. |

## Steps
1. **Supabase.** Run migrations 001 to 011 in order. 011 closes Supabase's public Data API to our tables. Create the limited login from docs/HARDENING.md. Turn on CAPTCHA, email confirmation and the OAuth server (docs/MCP.md).
2. **Python service.** Build the image, run it locally with `docker run -p 8080:8080 -e ENGINE_SECRET=... image`, scan one photo, then deploy. Set ENGINE_SECRET and ANTHROPIC_API_KEY as host secrets. Run at least 1 instance always (a cold start loads the models). Set concurrency to 2.
3. **API Worker.** Create the private R2 bucket, then set each of these with `npx wrangler secret put NAME`: SUPABASE_URL, DATABASE_URL (the limited login), ENGINE_URL, ENGINE_SECRET, PUBLIC_URL, and optionally SUPABASE_SECRET_KEY (account deletion). Leave RESEARCH_TOOLS and OPENALEX_API_KEY unset for a public launch. Put the Worker behind your own domain.
4. **Web app.** Set VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and VITE_TURNSTILE_SITE_KEY as build variables; leave VITE_RESEARCH_TOOLS unset. Add the headers from deploy/web-headers.template. Point `/api` at the Worker (the dev proxy does this locally; in production use a Pages rule or call the Worker's address and set CORS in the API: CORS is written: set ALLOWED_ORIGIN on the Worker to the web app address and VITE_API_URL at build time).
5. **Load the alert data** (services/research-engine/data/alerts.jsonl) into the image or a mounted file, and make a monthly update routine.
6. **Smoke test on the live address:** sign up, scan, AI helper, data page, export, delete a throwaway account, second-user privacy check.

## Known gaps in this plan
- Set ALLOWED_ORIGIN (Worker) and VITE_API_URL (web build). Without them the deployed web app cannot reach the API.
- The Python service is reachable over the internet and protected only by the shared secret. Prefer a private network or a host that can restrict callers.
- No monitoring, alerts or backup test yet.
