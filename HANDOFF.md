# MEDIGUARD RESEARCH LAB — MASTER PROJECT HANDOFF

You are Claude Code acting as a senior full-stack architect, research software engineer, AI/ML engineer, security engineer, and academic research assistant.

Your task is to design, implement, test, document, and prepare for deployment a production-quality public research platform called MediGuard Research Lab.

Do not merely create a prototype or write a plan. Inspect the available files and repository, establish the architecture, and implement the application incrementally.

---

## 0. Phase 0 addendum (read first; supersedes conflicting text below)

Source: docs/PHASE0.md (Phase 0 report). Evidence labels: Verified, Not verified, Proposed.

### Findings (Verified from supplied files)
- Dataset `MediGuard_Sample_Dataset.xlsx`: 1 sheet, 300 rows, 12 columns, 150 Genuine / 150 Counterfeit, no missing values, no duplicate rows, no image paths, no images.
- Severe target leakage: Barcode, QR_Status, OCR_Text_Match, Blockchain_Verified, Package_Color, Expiry_Date, Manufacturer, Image_ID prefix and Batch prefix each reveal the label. Tablet_Shape is constant. The file is a demo fixture for the leakage detector ONLY, never research evidence.
- Manuscript `.docx`: Section 7 ("Simulated") reports accuracy/precision/recall/F1, 1.8 s verification time and "100%" tamper resistance on "5,000 images". No such dataset or experiment exists. These numbers are Not verified and must be removed or labelled placeholders.
- Manuscript has thin methodology, unsupported related-work and gap claims, incomplete references (not yet checked against Crossref/OpenAlex), and no limitations/ethics/data-availability sections.
- Project page (mediguard-delta.vercel.app) is a static HTML page: unsourced statistics, dead literature links, team list differs from manuscript authors.
- Paper Orchestra (google-research/paper-orchestra): Apache-2.0 per README; Python 3.11 CLI, not a hosted API; not an officially supported Google product. requirements.txt (unpinned): google-genai, joblib, json_repair, matplotlib, numpy, openai, opencv-python, pydantic, PyMuPDF, pymupdf4llm, pyOpenSSL, pypdf, python-dotenv, requests, rich, streamlit, thefuzz, tqdm. PyMuPDF/pymupdf4llm believed AGPL-3.0 (Not verified).

### Decisions
- DEC-001 (Accepted, pending license scan): Run Paper Orchestra and its adapter in a separate isolated container (services/research-engine/paper-orchestra). No shared imports with the rest of the monorepo. Publish that service's source under AGPL-compatible terms; preserve upstream Apache-2.0 LICENSE/NOTICE and the "not officially supported by Google" notice. Repository-wide license decided after dependency scan. Legal review of the service boundary needed before launch.
- DEC-002 (Accepted): The MediGuard paper is a PROPOSED FRAMEWORK. No experimental results are reported until real data exists. Experiment Lab starts empty. Remove/label manuscript Section 7 metrics. Add limitations, ethics, data-availability sections. Verify all references via Crossref/OpenAlex.
- DEC-003 (Provisional): Research engine hosted on Google Cloud Run (container). Change only if blocked; record any change.

### Still open (do not decide silently; propose options)
- Managed PostgreSQL vendor; authentication provider; LLM provider/keys and who pays; target journal and its current author instructions; manuscript title (handoff title vs current manuscript title); author vs contributor list.

### Constraints for the repository
- Never commit the xlsx, docx, real data, secrets or production env files. Use a gitignored `private/` folder.
- Do not list AI as an author. Do not claim Google affiliation or endorsement.

### Unfinished Phase 0 items (do these first)
1. Clone Paper Orchestra into a temp dir outside the repo. Read LICENSE, NOTICE, requirements.txt and pipeline source. Confirm inputs, outputs, citation handling, LaTeX toolchain needs, failure/resume behaviour.
2. Run pip-licenses. Confirm AGPL status of PyMuPDF/pymupdf4llm. Update DEC-001 with verified facts only.
3. Inspect this repository and report what exists.
4. Create PROGRESS.md and update docs/PHASE0.md.
Stop and report before Phase 1 Step B.

---

## 1. Product vision

MediGuard Research Lab is a web-based research environment for pharmaceutical authentication research.

It should support:

- Academic literature discovery and comparison.
- Research paper analysis and citation management.
- Dataset upload, exploration, cleaning, and validation.
- AI-assisted research workflows.
- Experiment tracking and reproducibility.
- Manuscript drafting and Springer Nature-oriented formatting.
- Research collaboration and project management.
- Transparent reporting of evidence, limitations, and experimental results.

The platform must distinguish between research hypotheses, implemented features, experimentally validated findings, and future proposed work.

Never represent a proposed feature as an implemented or validated feature.

## 2. Access and privacy model

The website should be publicly accessible.

Any user should be able to:

- Register an account.
- Verify their email.
- Sign in and sign out.
- Create research projects.
- Upload research documents and datasets.
- Manage their own research workspace.

Important: public website access does NOT mean public access to users' research data.

All projects, manuscripts, uploaded files, and datasets must be private by default.

Implement explicit sharing permissions, project-level access control, and secure account isolation.

## 3. Preferred technology architecture

Use the following architecture unless repository inspection identifies a strong technical incompatibility.

**Frontend**
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Responsive desktop and mobile interface.

**API and edge layer**
- Cloudflare Workers
- Hono
- Typed API contracts.
- Cloudflare Turnstile for bot protection.

**Database**
- Managed PostgreSQL.
- pgvector for semantic retrieval where appropriate.
- Database migrations.
- Tenant-aware access control.

**File storage**
- Cloudflare R2.
- Private buckets.
- Signed download/upload URLs.
- File validation and size limits.

**Background processing**
- Cloudflare Queues and Workflows where suitable.

**Research engine**
- Python and FastAPI.
- Independently deployable containerized service.
- Separate research-processing workloads from the edge API.

**Deployment**
- GitHub Actions.
- Cloudflare Pages or Workers for the web/API components as appropriate.
- Document the hosting requirements of the Python research engine.
- Use environment variables and secrets management.

Do not force Python research workloads into Cloudflare Workers if the runtime is incompatible.

## 4. Academic research integrations

Build provider adapters for academic literature discovery.

Prioritize:

1. OpenAlex
2. Crossref
3. Semantic Scholar
4. PubMed
5. Europe PMC

The application should support:

- Search across multiple academic sources.
- Compare search results.
- Detect duplicate papers.
- Retrieve metadata.
- Identify DOI records.
- Export citations.
- Store source provenance.
- Display publication and author metadata.
- Track retrieval timestamps.

Do not invent article titles, authors, DOIs, publication dates, or journal information.

If metadata is unavailable, clearly mark it as unavailable.

Respect API terms, rate limits, access policies, and attribution requirements.

## 5. Google Research Paper Orchestra

Repository: https://github.com/google-research/paper-orchestra

Inspect the repository before integrating it.

Determine:

- License.
- Dependencies.
- Supported runtime.
- Execution model.
- Inputs and outputs.
- Integration limitations.

Create a MediGuard adapter around the actual supported interface.

Do not assume it is a hosted API or that it can execute directly inside Cloudflare Workers.

Preserve upstream attribution and licensing requirements.

Do not claim official Google endorsement or affiliation.

## 6. MediGuard research workspace

Implement the following application modules.

**A. Dashboard**
- Research project overview.
- Recent activity.
- Research progress.
- Dataset status.
- Experiment status.
- Literature review progress.
- Manuscript status.

**B. Literature review**
- Multi-provider search.
- Search history.
- Paper comparison.
- DOI lookup.
- Abstract and metadata viewer.
- Citation export.
- Research gap tracking.

**C. Dataset laboratory**
- Upload CSV, XLSX, and supported research files.
- Preview tabular data.
- Inspect column types.
- Identify missing values.
- Detect duplicates.
- Explore class distributions.
- Generate descriptive statistics.
- Create reproducible preprocessing records.
- Export cleaned datasets.

Do not automatically modify original uploaded files.

**D. AI research assistant**

Support:
- Literature synthesis.
- Research question refinement.
- Methodology suggestions.
- Paper structure assistance.
- Dataset analysis assistance.
- Citation verification workflows.
- Research limitation identification.

Every generated claim must be traceable to its source or clearly labelled as model-generated reasoning.

**E. Experiment laboratory**
- Experiment configuration.
- Dataset version.
- Model configuration.
- Training and evaluation metadata.
- Metrics.
- Experiment logs.
- Reproducibility information.
- Comparison between experiments.

Never fabricate experiment results.

**F. Manuscript studio**
- Structured manuscript editor.
- Abstract.
- Keywords.
- Introduction.
- Related work.
- Methodology.
- Results.
- Discussion.
- Limitations.
- Conclusion.
- References.

Support Springer Nature-oriented formatting as a configurable manuscript export workflow.

Do not claim that a manuscript is accepted, compliant, or ready for submission without checking the target journal's current author instructions.

The platform must never automatically submit manuscripts to journals.

**G. Project management**
- Research tasks.
- Milestones.
- Team members.
- Project notes.
- Activity history.
- Explicit sharing permissions.

## 7. MediGuard flagship research project

Use this as the initial research project:

Proposed title:

"MediGuard: An Explainable Hybrid Framework for Pharmaceutical Authentication Using Blockchain-Based Traceability, Computer Vision, and AI-Driven Anomaly Detection."

The initial research direction concerns pharmaceutical authentication using a combination of:

- Blockchain-based traceability.
- Computer vision.
- OCR.
- AI-driven anomaly detection.
- Pharmaceutical packaging analysis.

Potential architectural elements previously discussed include:

- Flutter consumer application.
- Django REST API.
- JWT authentication.
- Hyperledger Fabric.
- OpenCV.
- CNN-based image analysis.
- OCR.
- PostgreSQL.

Treat these as proposed or previously discussed components until verified against the actual source documents and implementation.

## 8. Dataset and source-file verification

Inspect the actual supplied files before drawing conclusions.

Expected source files may include:

- MediGuard_Sample_Dataset.xlsx
- MediGuard research paper-2 copy.docx

Do not assume their contents from their filenames or from previous summaries.

For the Excel dataset:
- Inspect all worksheets.
- Inspect column names and data types.
- Determine record counts.
- Examine class distributions.
- Identify missing values.
- Identify duplicate records.
- Identify suspicious target leakage.
- Check whether image paths correspond to actual accessible images.
- Determine whether the dataset supports the proposed research claims.

For the manuscript:
- Extract the actual text.
- Preserve its intended research direction.
- Identify missing methodology details.
- Identify unsupported claims.
- Identify missing references.
- Compare manuscript statements with the actual dataset.

If files are unavailable, ask for them. Never silently invent their contents.

## 9. Research integrity — mandatory

This is an academic research platform, not a paper-fabrication tool.

Never fabricate:
- Citations.
- DOIs.
- Authors.
- Affiliations.
- Experimental results.
- Accuracy percentages.
- Dataset statistics.
- Ethics approvals.
- Funding statements.
- Reviewer comments.
- Journal acceptance.
- Research contributions.

Every research statement should have a clear evidence status:

1. Verified from source.
2. Supported by literature.
3. Experimentally validated.
4. Inferred.
5. Proposed.
6. Not yet verified.

For AI-generated content, preserve references and identify uncertainty.

Human researchers must approve final manuscripts.

AI must not be listed as an academic author.

## 10. Security requirements

Implement:
- Secure password handling through a suitable authentication provider.
- Email verification.
- Password reset.
- Secure session management.
- Authorization checks on every protected API.
- Tenant isolation.
- Private file storage.
- Signed URLs with short expiration.
- Upload validation.
- Rate limiting.
- API quotas.
- Request validation.
- Audit logs.
- Account deletion and data export workflows.
- Admin access controls.
- Abuse prevention.

Never expose secrets in frontend code or public GitHub commits.

Provide ".env.example" with placeholders only.

Do not commit real credentials, private datasets, personal information, or production environment files.

## 11. User interface direction

Build a professional scientific research interface.

Design principles:
- Modern academic SaaS aesthetic.
- Clean typography.
- High information density without clutter.
- Light and dark themes.
- Responsive layouts.
- Accessible contrast.
- Clear loading, empty, success, and error states.
- Reusable components.
- Consistent navigation.

The application should feel like a serious research platform, not a generic chatbot dashboard.

## 12. GitHub repository

Prepare a public repository named:

"mediguard-research-lab"

Include:
- README.md
- CLAUDE.md
- LICENSE
- CONTRIBUTING.md
- CHANGELOG.md
- Architecture documentation.
- API documentation.
- Database schema and migrations.
- Deployment documentation.
- Security and privacy documentation.
- Testing instructions.
- Environment example.
- CI/CD workflows.

Never publish private research files or real user datasets.

Use a suitable open-source license only after confirming compatibility with all dependencies and upstream components.

## 13. Implementation workflow

Work in phases.

**Phase 0 — Inspection**
- Inspect the existing repository.
- Inspect all supplied research documents.
- Inspect the Paper Orchestra repository.
- Identify missing information.
- Create an implementation plan.

**Phase 1 — Foundation**
- Set up the monorepo.
- Configure frontend.
- Configure API.
- Configure database.
- Configure authentication.
- Create shared types and validation.

**Phase 2 — Core platform**
- Dashboard.
- User accounts.
- Research projects.
- File storage.
- Project permissions.

**Phase 3 — Research integrations**
- Literature providers.
- Search aggregation.
- Citation management.
- Research assistant.

**Phase 4 — Dataset and experiments**
- Dataset laboratory.
- Data validation.
- Experiment tracking.
- Reproducibility.

**Phase 5 — Manuscript studio**
- Structured editor.
- Citation integration.
- Springer-oriented formatting.
- Export workflows.

**Phase 6 — Security and quality**
- Automated tests.
- Authorization tests.
- Tenant-isolation tests.
- Upload-security tests.
- Accessibility checks.
- Performance checks.

**Phase 7 — Deployment**
- GitHub Actions.
- Cloudflare deployment.
- Database configuration.
- R2 configuration.
- Research engine deployment.
- Production environment documentation.

## 14. Working rules

1. Start by inspecting files and the existing repository.
2. Do not generate a massive unverified codebase in one response.
3. Implement in small, testable increments.
4. Maintain a "PROGRESS.md" file.
5. Maintain a "DECISIONS.md" file for architecture decisions.
6. Run tests after meaningful changes.
7. Fix errors before continuing.
8. Do not leave fake buttons or nonfunctional UI.
9. Do not use placeholder data as real research evidence.
10. Never expose secrets.
11. Do not claim deployment success without verifying it.
12. Ask only when a decision genuinely blocks implementation.
13. Choose sensible defaults for noncritical decisions.
14. Keep documentation updated as the architecture evolves.

## 15. First task

Complete the unfinished Phase 0 items in section 0, then produce (updating docs/PHASE0.md):

1. A source-file inventory.
2. A dataset assessment.
3. A manuscript assessment.
4. A Paper Orchestra compatibility assessment.
5. An architecture diagram.
6. A security and privacy threat assessment.
7. A phased implementation checklist.
8. A list of unresolved decisions.

After the report is approved, begin Phase 1.

Your goal is to build a real, testable, secure, deployable research platform while maintaining strict academic integrity.

Do not fabricate progress, evidence, results, or deployment status.
