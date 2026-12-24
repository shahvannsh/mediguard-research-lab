# Hardening checklist

## 1. Limited database login (do before real users)
The API should not connect as the admin user. In the Supabase SQL editor (use your own password, never commit it):
```sql
create role mediguard_api login password 'REPLACE-WITH-A-LONG-RANDOM-PASSWORD' nosuperuser nocreatedb nocreaterole noinherit;
grant app_user to mediguard_api;
```
Then set DATABASE_URL to the pooler string with user `mediguard_api.<project-ref>`. Keep the admin login only for running migrations.
`noinherit` means the login has no rights of its own; it can only act through `app_user`, which is limited by row-level security.

## 2. Bot protection on sign-up
In Cloudflare create a Turnstile widget (free). In Supabase: Authentication > Attack Protection > enable CAPTCHA, choose Turnstile, paste the SECRET key there.
In apps/web/.env.local set VITE_TURNSTILE_SITE_KEY (the public site key). Also turn on Supabase's email confirmation and its rate limits.

## 3. Daily caps (built, in the database): scan 30, AI helper 20, search 100 per user per UTC day.
Quotas (built): 20 projects per user, 20 files per project, 100 MB files per user, 200 papers and 200 experiments per project.

## 4. Still to do
- Allow only your web address in CORS when the web app and API are on different hosts.
- Set a monthly spending limit in the Anthropic account and the OpenAlex account.
- Privacy policy and terms; decide how long audit logs and usage counters are kept.
- Delete-account does not cancel usage history that other tables hold; review.
- Scan files for malware if file uploads stay public.
- Security review and accessibility testing.

## Switches added in the risk review
- Research tools are OFF by default in public builds. Turn them on for your own use with `VITE_RESEARCH_TOOLS=1` in apps/web/.env.local AND `RESEARCH_TOOLS=1` in apps/api/.dev.vars.
- At most 2 photo scans run at once (`SCAN_CONCURRENCY` in the Python window); extra requests get "busy, try again".
