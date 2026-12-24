> **Superseded.** This is the original plan for a research platform. MediGuard is now a medicine-checking app. For what exists today, read README.md, DECISIONS.md, PROGRESS.md and the deploy/ folder.

# Security and Privacy Baseline

## Defaults
- Public landing pages; authenticated private workspaces.
- Projects, manuscripts, datasets, and exports private by default.
- Explicit project sharing with least-privilege roles.
- No public bucket access for user files.

## Authentication and authorization
- Use a maintained authentication provider or carefully reviewed implementation.
- Verify email and support secure password reset.
- Use secure, HttpOnly, SameSite cookies where applicable.
- Enforce authorization server-side for every object access.
- Never trust user/tenant identifiers from client payloads.
- Test cross-tenant read, update, delete, and export paths.

## File handling
- Allowlist required formats and enforce size limits.
- Validate content, not only filename extensions or MIME headers.
- Store outside executable web roots.
- Use private R2 objects and short-lived signed URLs.
- Scan or safely sandbox risky documents where feasible.
- Protect parsers against malformed and resource-exhaustion inputs.
- Preserve originals and record hashes.

## API and AI protections
- Rate limit registration, login, search, uploads, and AI endpoints.
- Apply quotas and budget controls to expensive providers/models.
- Validate inputs and outputs.
- Treat uploaded documents and retrieved web content as untrusted data; defend against prompt injection.
- Prevent SSRF and arbitrary URL fetching.
- Keep provider keys server-side.

## Operations
- Secrets manager/environment bindings; never commit `.env`.
- Audit security-sensitive events without logging passwords, tokens, or document contents.
- Account export and deletion workflows.
- Backups, retention policy, incident response, and dependency scanning.
- Admin actions require explicit authorization and audit logging.

## Threat-model checklist
Review tenant escape, IDOR, session theft, credential stuffing, malicious uploads, parser exploits, SSRF, prompt injection, data exfiltration, abuse/cost exhaustion, misconfigured R2 access, leaked secrets, and insecure exports.
