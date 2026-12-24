# Launch checklist
Tick each only after verifying it yourself. Risk numbers refer to the risk register.

## Must be done before any public user
- [ ] Pharmacist or regulator reviewed every message and the AI prompt (S1, A1)
- [ ] 5 to 8 real packs scanned, errors fixed (S2)
- [ ] Second-user privacy test passed on live Supabase (P1)
- [ ] Engine secret replaced; Python service not openly reachable (P2, P3)
- [ ] CDSCO data licence settled (D1)
- [ ] Turnstile, email confirmation and Supabase rate limits on (P4)
- [ ] Web headers enforced after a report-only trial (P5)
- [ ] ALLOWED_ORIGIN and VITE_API_URL set, and the live web app reaches the API (P6)
- [ ] Spending limits set with the AI provider (A3)
- [ ] Limited database login in use (docs/HARDENING.md)
- [ ] Migration 011 applied (closes the Data API to our tables), and checked on the live project
- [ ] Privacy policy and terms in place (L2, L3); legal advice on L1
- [ ] Monitoring, error alerts, a backup test and a written runbook (V3)
- [ ] Name and trademark check (L4)
- [ ] Manuscript: simulated results removed (R1)

## Soon after
- [ ] Hindi and Marathi (S5); foreign-pack message (S6)
- [ ] Monthly data update routine (D2)
- [ ] Accessibility test with a screen reader and on small phones
- [ ] Test the MCP connection with a real AI app (M4)
