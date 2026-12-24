> **Superseded.** This is the original plan for a research platform. MediGuard is now a medicine-checking app. For what exists today, read README.md, DECISIONS.md, PROGRESS.md and the deploy/ folder.

# Deployment Guide — Target Plan

This is a target deployment design, not a claim that infrastructure has already been provisioned.

## Components
- Frontend/API edge: Cloudflare Pages/Workers as supported by the selected framework and runtime.
- Database: managed PostgreSQL with TLS, backups, migrations, and restricted network access.
- File storage: private Cloudflare R2 bucket.
- Async processing: Cloudflare Queues/Workflows where appropriate.
- Research engine: separately hosted container running Python/FastAPI.
- CI/CD: GitHub Actions with environment-scoped secrets.

## Environments
Maintain separate development, staging, and production environments. Use separate databases, buckets, credentials, and provider quotas. Never use production user data in local tests.

## Required configuration
Populate deployment secrets through the hosting provider's secret manager. `.env.example` is a template only and contains no real credentials.

## Release checklist
1. Review migrations and backup/restore plan.
2. Configure authentication callback URLs and email verification.
3. Configure private R2 access and signed URL expiry.
4. Configure CORS, CSP, TLS, rate limits, and Turnstile.
5. Configure queue bindings and research-engine endpoint.
6. Run tests and security checks in CI.
7. Deploy staging and run smoke tests.
8. Verify health checks, logs, metrics, and alerts.
9. Promote to production with rollback plan.
10. Document deployed versions and verify public routes.

Do not report deployment success until a real deployment and health checks have been observed.
