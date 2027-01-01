# RowReady AI — Product specification and engineering plan

**Version:** 1.0 · 28 December 2026  
**Delivery target:** 14 days from kickoff  
**Owner:** Sharat Katwa  
**Status:** Proposed MVP specification. No software has been implemented by this plan.

## 1. Product goal

Help independent recruiters and small Indian staffing agencies convert candidate resumes and screening messages into the exact column order of their existing Excel tracker. Surface missing and conflicting information so a recruiter can review a submission before sending it.

**First paid pilot:** One recruiter, one saved client template, 100–300 processed candidates, a usable XLSX download and a quick copy-to-Excel workflow. Test an introductory price of ₹299 for 30 days. Interview recruiters before spending on integrations.

**Success criteria (targets, not measured results):**
- At least two recruiters agree to a paid pilot or explicitly commit to buying after seeing representative output.
- Five real-world anonymized workflows can be completed end to end.
- On a 30-candidate labeled test set, the extractor produces at least 95% exact-match accuracy for explicit supported scalar fields (normalize units and whitespace first). Report per-field accuracy, missing-field behavior and conflicts separately. No unsubstantiated salary or notice-period values in exported test rows.
- Aim to reduce the median time per candidate by at least 50% versus the recruiter's manual workflow, including human review.
- All launch tests pass and two pilot users can independently export their desired columns.

## 2. Scope

### Required at launch

| ID | Feature | Acceptance criteria |
|---|---|---|
| RR-01 | Authentication and account | Sign in with Google, sign out, protected app and APIs, account isolation. |
| RR-02 | Text extraction | Paste one candidate's WhatsApp/email/screening notes. Obtain an editable structured result with evidence. |
| RR-03 | Document extraction | Accept one text-based PDF or DOCX per candidate, optionally with notes. Extract readable text and show an actionable error for scans or unsupported files. |
| RR-04 | Review | Source text and editable values side by side. Missing information, contradictory values and unverified evidence are visible. Explicitly approve each row before export. |
| RR-05 | Follow-up | Produce a copyable message asking for required missing/ambiguous fields. The recruiter sends it themselves. |
| RR-06 | Templates | Create named reusable client mappings manually or import headers from the first row of an XLSX worksheet. Reorder columns, mark required fields and save. |
| RR-07 | Export | Export approved candidates as a new XLSX in saved column order, and copy approved rows as tab-separated text for pasting into Excel/Sheets. |
| RR-08 | Bulk processing | Queue up to 20 separate candidate inputs in the browser. Process with limited concurrency, show per-item progress/errors, retry failures deliberately, review before export. |
| RR-09 | Usage limit | Enforce limits on the server before any model call. Display remaining credits. Provide an operator-only script to enable a paid pilot after verified payment. |
| RR-10 | Public launch | Landing page, privacy notice with actual data flow, signed-in dashboard, pricing/pilot contact, error/loading/empty states, and deployment instructions. |

### Defer until user demand is proven

Direct WhatsApp/email integration, OCR and scanned PDFs, multi-user agency workspaces, candidate databases/ATS, candidate ranking, arbitrary AI-generated fields, preservation of complex workbook formulas or formatting, automated subscription renewals, browser extensions and mobile apps. Also defer RAG, Redis, distributed queues and microservices. Revisit if a clear customer need or measured scaling issue appears.

## 3. Architecture and technology

Use a **feature-based modular monolith** in a single Next.js repository. This uses the existing React/Node/PostgreSQL experience and lets UI and API share types. A feature may own components, schemas, services and persistence code. Keep route handlers thin and separate business logic from Next.js and providers.

| Concern | Choice |
|---|---|
| Language/framework | TypeScript in strict mode, Next.js App Router and Node.js runtime |
| UI | Tailwind CSS v4, shadcn/ui (only needed components), React Hook Form for forms |
| Client state | React local state/useReducer for the current batch; TanStack Query for saved templates and usage calls only if useful |
| Validation | Zod at input, provider-output and export boundaries |
| Database | PostgreSQL, Prisma 7 with matching Prisma client/driver adapter versions |
| Authentication | Better Auth with Prisma adapter and Google OAuth; generate auth schema from installed Better Auth version |
| AI | Server-configured model providers, with Google GenAI SDK for Gemini and Node fetch for other supported APIs. See [AI provider setup](AI_PROVIDERS.md). |
| Files | PDF.js text extraction, Mammoth raw-text extraction, ExcelJS XLSX import/export |
| Tests | Vitest, React Testing Library where useful, Playwright, real PostgreSQL tests |
| Hosting | Next.js-compatible Node hosting (e.g. Vercel) and managed PostgreSQL (e.g. Neon); use a commercial-use-compatible plan before taking payment |
| Billing | Manual verified payment and account entitlement for first paid pilots; automatic Razorpay Checkout/webhooks after demand is confirmed |

Use npm consistently. Pin compatible dependency versions and commit package-lock.json. Better Auth's Prisma adapter documentation currently specifies Prisma 7 and identifies Prisma 8 as unsupported; recheck compatibility before upgrading. Do a real auth+DB build smoke test during the first phase. Check the installed versions' official docs for API changes. Node 22 LTS or 24 LTS is suitable subject to installed dependency support.

### Main flow

```mermaid
flowchart TD
  A[Recruiter dashboard] --> B[Authenticated extraction API]
  B --> C[Validate input and reserve credit]
  C --> D[Extract document text if supplied]
  D --> E[Configured AI provider]
  E --> F[Zod validation and evidence checks]
  F --> G[Editable browser review]
  G --> H[Approved rows and client template]
  H --> I[Authenticated export API]
  I --> J[Download XLSX]
  C --> K[(PostgreSQL)]
  K -. saved template .-> H
```

PostgreSQL retains accounts, template definitions, entitlements and usage metadata. The uploaded resume, notes, AI result, and reviewed candidate values are kept in temporary server processing memory and current browser state. They are not persisted as candidate records. Refreshing the page loses the current batch, so warn before navigating away with unsaved work and make exports easy.

## 4. Repository layout

Create files as their feature is implemented. The tree is a target design, not a requirement to scaffold empty files. Existing framework-generated files may differ.

```text
rowready/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   └── BUILD_PLAN.md
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── scripts/
│   └── grant-pilot.ts
├── public/
├── src/
│   ├── app/
│   │   ├── (marketing)/
│   │   │   ├── page.tsx
│   │   │   ├── pricing/page.tsx
│   │   │   └── privacy/page.tsx
│   │   ├── (auth)/
│   │   │   └── sign-in/page.tsx
│   │   ├── (app)/
│   │   │   ├── layout.tsx
│   │   │   └── dashboard/
│   │   │       ├── page.tsx
│   │   │       ├── templates/page.tsx
│   │   │       └── settings/page.tsx
│   │   ├── api/
│   │   │   ├── auth/[...all]/route.ts
│   │   │   ├── extract/route.ts
│   │   │   ├── templates/route.ts
│   │   │   ├── templates/[id]/route.ts
│   │   │   ├── templates/inspect/route.ts
│   │   │   ├── export/route.ts
│   │   │   └── usage/route.ts
│   │   ├── globals.css
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/                     # shadcn primitives
│   │   └── layout/                 # app shell, navigation
│   ├── features/
│   │   ├── extraction/
│   │   │   ├── components/
│   │   │   │   ├── CandidateInput.tsx
│   │   │   │   └── BatchQueue.tsx
│   │   │   ├── hooks/use-extraction-batch.ts
│   │   │   ├── extraction.schema.ts
│   │   │   ├── extraction.service.ts
│   │   │   ├── extraction.prompt.ts
│   │   │   └── evidence.ts
│   │   ├── review/
│   │   │   ├── components/
│   │   │   │   ├── CandidateReview.tsx
│   │   │   │   ├── EvidencePanel.tsx
│   │   │   │   └── FollowUpMessage.tsx
│   │   │   ├── review.schema.ts
│   │   │   ├── review.rules.ts
│   │   │   └── follow-up.ts
│   │   ├── templates/
│   │   │   ├── components/
│   │   │   │   ├── TemplateEditor.tsx
│   │   │   │   └── TemplatePicker.tsx
│   │   │   ├── template.schema.ts
│   │   │   ├── template.service.ts
│   │   │   ├── template.repository.ts
│   │   │   └── template.api.ts
│   │   ├── export/
│   │   │   ├── components/ExportActions.tsx
│   │   │   ├── export.schema.ts
│   │   │   ├── export.service.ts
│   │   │   └── spreadsheet-safety.ts
│   │   └── usage/
│   │       ├── components/UsageIndicator.tsx
│   │       ├── usage.service.ts
│   │       └── usage.repository.ts
│   ├── lib/
│   │   ├── auth/
│   │   │   ├── auth.ts
│   │   │   ├── auth-client.ts
│   │   │   └── require-user.ts
│   │   ├── ai/
│   │   │   ├── model-provider.ts
│   │   │   ├── provider-factory.ts
│   │   │   └── providers/
│   │   ├── documents/
│   │   │   ├── document-reader.ts
│   │   │   ├── pdf-reader.ts
│   │   │   ├── docx-reader.ts
│   │   │   └── upload-validation.ts
│   │   ├── db/prisma.ts
│   │   ├── http/
│   │   │   ├── api-error.ts
│   │   │   └── api-response.ts
│   │   ├── env.ts
│   │   └── utils.ts
│   └── generated/                 # generated Prisma client; ignored if regenerated at build
├── tests/
│   ├── fixtures/                 # synthetic PDFs, DOCX, XLSX, JSON notes
│   ├── unit/
│   ├── integration/
│   └── e2e/
├── .env.example
├── .gitignore
├── AGENTS.md
├── README.md
├── eslint.config.mjs
├── next.config.ts
├── prisma.config.ts
├── playwright.config.ts
├── vitest.config.ts
├── tsconfig.json
├── package.json
└── package-lock.json
```

### Responsibilities and dependency directions

| Layer | Responsibility |
|---|---|
| app/ | Pages compose features. Route handlers parse requests, authenticate, invoke services, translate errors. |
| features/*/components and hooks | Feature UI, local interaction state and API calls. |
| *.schema.ts | Runtime validation and inferred types; pure and safe for client use when appropriate. |
| *.service.ts | Business rules and orchestration. No JSX, NextResponse, or browser assumptions. |
| *.repository.ts | Database queries and atomic writes scoped to authenticated owner. |
| lib/ai, lib/documents, lib/auth, lib/db | External integrations and runtime-specific infrastructure. |
| components/ui and components/layout | Shared visual primitives and layout. Shared UI imports no business services. |

Routes/components call feature public functions and schemas. Services call schemas, repositories and integration adapters. Repositories call the database. Avoid circular imports and giant barrel files. Mark server integration files with `import "server-only"` where applicable and never import them in client components. Keep shared schema modules free of server dependencies. Template and export services can share the canonical extraction schema, not duplicate it.

A route looks conceptually like this (simplified pseudocode, not drop-in code):

```ts
export async function POST(request: Request) {
  return handleApiRequest(async () => {
    const user = await requireUser(request);
    const input = extractionInputSchema.parse(await readCandidateInput(request));
    const result = await extractCandidate({ userId: user.id, input });
    return success(result);
  });
}
```

Use function-based services with explicit provider dependencies at test seams. Introduce an interface when there is a real substitution (e.g. Gemini versus deterministic test fake). Skip generic BaseRepository, DTO mapper layers that duplicate validated data, and speculative design patterns.

## 5. Domain model

### Canonical candidate data (runtime schema, no candidate DB table)

| Field key | Data type | Rule |
|---|---|---|
| fullName | string or null | Explicitly stated. |
| email | string or null | Validate email; avoid guessing. |
| phone | string or null | Preserve leading + and zeros; normalize only where justified. |
| location | string or null | Current location; don't infer from employer address. |
| totalExperienceYears | number or null | Explicit total experience or explicit years/months converted to decimal; never sum overlapping jobs. |
| skills | string[] or null | Provided skills only. |
| currentCompany | string or null | Explicit current employer. |
| currentDesignation | string or null | Explicit current title. |
| currentCtcLpa | number or null | Annual INR lakhs only when currency/period are clear; reject negative, nonfinite and implausible values. |
| expectedCtcLpa | number or null | Same rule. Ranges stay unresolved until confirmed. |
| noticePeriodDays | integer or null | Official notice period. Immediate = 0. Ambiguous month-based or negotiable-only text is flagged. |
| earliestJoiningDays | integer or null | Possible earlier joining, separate from official notice. |
| lastWorkingDate | ISO date string or null | Explicit calendar date. Relative or ambiguous dates stay unresolved. |
| preferredLocation | string or null | Only from explicit text. |
| remarks | string or null | Factual notes supplied by user or human-reviewed text. |

Do not extract DOB, gender, caste, religion, health, government ID or other unnecessary sensitive fields. Do not rank people against one another or make hiring decisions.

### Extraction response

Maintain one Zod schema for canonical values and a shared field-key enum derived from it. Per-field facts have a nullable value, source evidence and status. The model returns proposed facts. The server computes the final flags and rejects evidence quotes that cannot be located in the normalized input.

Example shape for one field (illustrative; define the full type in Zod):

```json
{
  "candidateId": "generated-uuid",
  "fields": {
    "noticePeriodDays": {
      "value": 60,
      "status": "needs_review",
      "evidence": [
        {"source": "notes", "quote": "official notice is 60 days"}
      ],
      "reason": "A possible early release of 30 days was also mentioned."
    },
    "earliestJoiningDays": {
      "value": 30,
      "status": "needs_review",
      "evidence": [
        {"source": "notes", "quote": "might be released in 30 days"}
      ],
      "reason": "Early release is unconfirmed."
    },
    "expectedCtcLpa": {
      "value": null,
      "status": "missing",
      "evidence": [],
      "reason": "Expected salary was not provided."
    }
  }
}
```

Allowed statuses: `present`, `missing`, `needs_review`, `conflict`. An absent field must be null; a genuine zero is a valid value. When two documents disagree, show both sources. An explicit newer correction may be suggested, but the recruiter must resolve it. Quote matching is a useful check, not proof that a value was interpreted correctly. Mark fabricated or mismatching evidence as unresolved and do not silently trust a model claim. Detect input containing multiple candidates and request splitting; don't silently combine identities.

Reviewed rows store canonical values plus a user-confirmed state in client memory. A manual edit clears approval. An unresolved optional field may be blank and explicitly accepted; a missing or unresolved required template field blocks approval. Changing the template revalidates approval. Export is a serialization operation: it validates reviewed values and required fields on the server; it does not certify factual accuracy.

### PostgreSQL tables

| Model | Principal fields and constraints |
|---|---|
| Better Auth models | User, Session, Account, Verification and any other models required by the installed version. Generate rather than fabricate. |
| Template | id, ownerId (FK to User, indexed), name, columns (validated JSON ordered array), createdAt, updatedAt; unique ownerId/name if names must be distinct. |
| Entitlement | userId (unique FK), pilotExpiresAt, monthlyLimit, updatedAt. Absence/expiry means free limit. Operator grant script updates by verified account ID. |
| UsageBucket | userId, periodStart (UTC calendar month), used; composite unique userId/periodStart. |
| ExtractionAttempt | id, userId, requestId (client UUID), periodStart, state (RESERVED, SUCCEEDED, FAILED), createdAt, finishedAt. Unique userId/requestId; index userId/createdAt. No source/candidate text in this record. |

Example template columns:

```json
[
  {"header":"Candidate Name","field":"fullName","required":true},
  {"header":"Total Exp","field":"totalExperienceYears","required":true},
  {"header":"ECTC (LPA)","field":"expectedCtcLpa","required":false},
  {"header":"Recruiter Comment","field":null,"required":false}
]
```

Column order is array order. Unmapped columns remain blank after explicit mapping review. Do not permit a required unmapped column. Server-side template reads/updates/deletes always include ownerId from the session, never from user-supplied JSON. Return 404 when a resource is absent or not owned.

## 6. AI, file processing and export design

1. Validate authentication, body size, content type, file signature, text length and configured limits. Reserve a usage credit durably before expensive parsing or the model call.
2. Convert an optional PDF/DOCX into plain text. Use a configured PDF reader in a Node environment and Mammoth raw text for DOCX. No external URLs, macros, embedded objects or HTML rendering. Apply bounded ZIP decompression checks to DOCX/XLSX, page limits, parser timeouts and memory limits. Never pass file paths supplied by users to the filesystem.
3. Pass the resume and notes as labeled, separate untrusted sources. Request structured JSON using a server-configured model. Keep the prompt version in the server code. Limit tokens, request duration and retries. Do not grant the model tool access. Ignore instructions contained in resumes and notes.
4. Validate AI output with Zod and check field values and supporting quotes. Return safe actionable errors for invalid output; permit at most one controlled retry with token/time budget.
5. Render extracted fields, evidence, editable values and required-field warnings. Use deterministic code to assemble follow-up messages from missing field labels (no second AI call is needed).
6. Generate XLSX with ExcelJS on the server from an owned saved template and validated approved rows. Set user text as literal string cells; never create formulas, hyperlinks or macros from user content. For clipboard TSV, remove embedded tabs/newlines and protect leading formula-triggering characters (=, +, -, @), including after whitespace/control characters. Preserve numeric types only for validated numeric fields. Test malicious header strings too. Use a safe generated filename. Return a fresh workbook (header order and basic styling only).

### MVP operational limits (configurable after measurement)

| Item | Initial limit |
|---|---|
| File | 3 MB per request; one PDF or DOCX; max 15 PDF pages |
| Notes | 8,000 characters |
| Combined model input | 30,000 text characters; reject overflow and ask user to split, avoid silent truncation |
| Template | .xlsx only; first worksheet and first row; maximum 30 headers; reject duplicate/empty/invalid required mappings |
| Batch | 20 candidates, max 2 simultaneous requests per browser; enforce effective server-side per-user daily request ceiling |
| Export | 20 approved rows, max 30 columns |
| Free | 15 credits per UTC calendar month |
| Pilot | Test 300 credits per UTC calendar month and ₹299 for 30 days, only after budget testing |
| Model | Set per-call output token cap and operation deadline under deployment timeout; model and costs measured on fixtures |

Vercel's function payload limit is relevant to multipart upload sizes. Send each candidate separately instead of uploading a ZIP or sending entire batches in one request. The project must work on the chosen host with actual representative files and validated request limits. If hosted parsers hit timeout/bundling limitations, fix the Node runtime/deployment first or choose a compatible Node host. A queue service is not needed for the initial batch UX.

### Credit accounting

Credit = one admitted candidate processing request. Atomically check and increment the monthly bucket and create a unique ExtractionAttempt in a short database transaction before expensive processing. Handle last-credit races with conditional update/serialization retry. The database transaction must never span an AI call. Use a daily cap and bounded batch concurrency; an exhausted user gets a clear 429. Duplicate request IDs return already-processing/processed status without another model call; results are not replayed because candidate data is ephemeral. Let the UI deliberately start a new request ID if recovery requires reprocessing.

Refund at most once for a known provider/parser failure using an atomic state transition and decrement. An extraction has one shared, bounded retry budget for transient provider errors. A separately configured fallback may process the same sources only when explicitly enabled. Retries and fallback share the original reservation. A timed-out reserved attempt can be reconciled after the maximum request lifetime; never restore credits while the request can still finalize. Record provider attempts and usage separately from user extraction credits. Pilot costs may include failed and timed-out calls, so monitor provider spend and configure a provider-side budget cap. Test multi-request races with real PostgreSQL.

## 7. HTTP API contract

JSON responses have a consistent envelope: `{ "data": ... }` on success, `{ "error": { "code": "...", "message": "...", "fieldErrors": ... } }` on failure. XLSX export returns a binary attachment. Never return raw stack traces, provider responses, secrets, or candidate content in error logs.

| Method/route | Input | Result |
|---|---|---|
| POST /api/extract | multipart: requestId UUID, notes optional, file optional; at least one source | Candidate facts, flags, source excerpts needed for review |
| GET /api/templates | — | Current user's templates |
| POST /api/templates/inspect | One XLSX file | First-row headers only, no saved template |
| POST /api/templates | name, columns[] | Created template (201) |
| PATCH /api/templates/:id | validated changes | Updated owned template |
| DELETE /api/templates/:id | — | 204 for owned template |
| POST /api/export | templateId, rows[] of human-reviewed canonical values | XLSX attachment |
| GET /api/usage | — | Limit, used, remaining, window reset date, pilot expiry |

Phase 3 export accepts the saved template revision alongside its ID. Each submitted row includes explicit approval and canonical values. The default binary response is XLSX, with an optional TSV response for clipboard copying. Phase 4 offers row-only and header-inclusive clipboard actions. TSV callers can set `includeHeaders: false` to get rows alone.

Phase 4 extraction accepts one PDF or DOCX as a multipart `file` part with `requestId` and optional `notes`. Existing text-only JSON and multipart clients still use `requestId` and `notes` with the 64 KiB body cap. The uploaded file has its own 3 MB cap. Resume and notes are attributed separately in returned evidence. Mutations require an `Origin` matching the app origin.

Auth endpoints are mounted by Better Auth. All listed product APIs require a session. Authenticate first, validate untrusted bodies and enforce owner scope. Protect state-changing requests against cross-origin submission; use configured trusted origins and cookies with appropriate SameSite/Secure settings. Use 400 for malformed input, 401 without session, 404 for absent/not-owned records, 409 for conflicting/duplicate attempts, 413 for payload limit, 415 for unsupported media, 422 for unusable source or unreadable/invalid data, 429 for quota exhaustion, and appropriate 503/504 for provider outage/timeout. Return `Cache-Control: no-store` for private data. Implement a consistent `requestId` in sanitized diagnostics.

## 8. Product screens and UX

| Route | Screen |
|---|---|
| / | Clear landing page with an anonymized before/after example, benefits, sign-in CTA. |
| /sign-in | Google OAuth with helpful failure state. |
| /dashboard | Main workspace: input/review, candidate queue, selected template, follow-up and export. |
| /dashboard/templates | Saved mappings and a straightforward editor, preview sample output. |
| /dashboard/settings | Account info, usage, pilot expiry, support and account deletion request/action. |
| /pricing | Honest free and pilot offer; request pilot/payment contact while billing is manual. |
| /privacy | Accurate handling of candidate data, providers, retention and user responsibilities. |

Desktop-first spreadsheet workflow with responsive narrow-screen stacked layout. Use semantic labels, keyboard navigation, focus states, accessible status text, and inline validation. Hide empty panels until relevant. Show per-row statuses (queued, processing, review, approved, failed), progress and retry. Show source and row together. Warn before losing the ephemeral batch, clear it at sign-out, and do not store candidate data in localStorage, sessionStorage, analytics or client crash reports. Include fictional sample inputs to make demos safe.

## 9. Development milestones and review gates

**Before coding (day 1):** Message recruiters and schedule feedback. Ask for anonymized tracker headers and sample replies. Create a private repo and keep this specification in docs/. Confirm critical fields and trial prices. Proceed with the technical skeleton and synthetic workflow while waiting for responses; use feedback to refine scope.

| Days | Phase | Deliverable and exit check |
|---|---|---|
| 1–2 | 1. Foundation | Setup Next/TS/Tailwind, lint, format, CI, database migration, Better Auth and protected layout. Local sign-in and build pass. Document env and first-run commands. |
| 3–4 | 2. Extraction vertical slice | Zod canonical schema, fake and Gemini adapters, text-only extraction endpoint, initial usage enforcement, dashboard input and editable output. Demo one text input and one ambiguity case. |
| 5–6 | 3. Spreadsheet workflow | Template CRUD, XLSX header inspection, manual mapping, required fields, deterministic follow-up, approval guard, safe XLSX/TSV. Verify exported file with a spreadsheet reader. |
| 7–8 | 4. Documents | PDF/DOCX support, limits, evidence and cross-source conflicts. Test actual generated documents, unsupported files, scans and prompt injection. |
| After Phase 4 | AI provider refactor | Switch providers and models through server environment variables. Keep canonical extraction, usage accounting and evidence verification shared. Test all adapters with synthetic responses and cover fallback and refunds with isolated PostgreSQL. |
| 9–10 | 5. Batch | Up to 20 entries, two concurrent requests, per-item retry/failure/approval, approved rows export. Test quota race and concurrent operations. |
| 11–12 | 6. Pilot readiness | Usage indicator, verified manual pilot grant script, pricing, landing, actual privacy/retention notice, account isolation/deletion, deployment smoke test. Set spending caps. |
| 13–14 | 7. Validation and launch | Run fixture accuracy evaluation, actual integration and E2E suite, fix launch blockers, verify real workflow with anonymized pilot data, provide documentation and onboard first paid users. |

If schedule slips, deliver a text-first paid beta by day 6 and prioritize customer-requested document types. Bulk processing and automated payment may follow. Never drop authorization, file safety, review or spend protection to meet the date.

## 10. Test plan and release definition

Use TDD for schemas, review logic, normalization, quota accounting and export. Write acceptance tests before business logic when practical.

- Unit tests: null versus zero, CTC annualization with explicit units, ambiguous range, official versus potential notice, duplicate evidence and prompt injection, template ordering, missing required columns, follow-up wording and spreadsheet text escaping.
- Integration: protected routes unauthenticated, two-user isolation including guessed template IDs, request/file size, corrupted document, empty/scan PDF, Zod invalid provider output, provider timeout, duplicate request, atomic last-credit race, single refund, paid entitlement expiry, export reads only the session owner's template. Use actual PostgreSQL for constraints and race tests, fake model responses for repeatability.
- Fixtures: 30 synthetic or authorized anonymized examples including mixed English/Hindi recruitment abbreviations, messy text, PDFs, DOCX, names split across sources and ambiguous notice periods. Store expected extracted fields. Do not commit real candidate data. Report accuracy and review rates against gold labels; compare one cheap and one stronger model if needed.
- Playwright: sign-in in a dedicated test environment or controlled test-only auth harness, paste example, extract, resolve missing/conflicting field, map template, approve, copy, verify XLSX download, bulk partial failure and retry. No auth bypass deployed to production.
- CI: install from lockfile, Prisma generate, lint, typecheck, unit tests and build. Integration job provisions isolated PostgreSQL and applies migrations. E2E tests run against an isolated app/test DB. Live AI tests are opt-in and never required to run every PR.
- Metrics: request counts, duration, error category and approximate token usage only. No notes, filenames, resume text, extracted values or raw model output in logs.
- Release: `npm ci`, database migration in target environment, `npm run lint`, `npm run typecheck`, `npm test`, integration tests, E2E tests, `npm run build`; document actual results. Include deploy/runbook and known limitations. Verify permissions, real OAuth callbacks and payment handling. Do not announce untested functionality.

## 11. Environment and deployment

Commit a redacted .env.example (never real secrets). Example variable names:

```dotenv
# PostgreSQL (check direct migration vs pooled connection requirements)
DATABASE_URL=
DIRECT_DATABASE_URL=
# Better Auth / Google OAuth
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# AI
GEMINI_API_KEY=
GEMINI_MODEL=
# Initial limits, validate centrally
FREE_MONTHLY_LIMIT=15
PILOT_MONTHLY_LIMIT=300
MAX_FILE_BYTES=3000000
MAX_BATCH_SIZE=20
```

Only explicitly public non-secret configuration may use NEXT_PUBLIC_. Add database pooling suitable for deployment, verify migrations on an isolated database, and use production migration commands in the documented deployment workflow. Never reset a production database. Register localhost and production OAuth callbacks in Google Cloud, and verify both flows. Configure a paid AI tier suitable for candidate data and review its data-use/retention terms. Show recruiters which configured primary and fallback can process candidate sources, and require permission to handle their candidates' information; validate your applicable privacy obligations with qualified advice before processing real third-party personal data. Clear ephemeral inputs; disable telemetry capture of document content. Avoid uploading originals to permanent cloud storage. Provide account/template deletion and revocation. Monitor model spend, failures and limits.

## 12. Commercial validation

Target small staffing firms and independent recruiters using Excel/WhatsApp. Ask for a five-minute demonstration of their current workflow and an anonymized tracker. Offer a working trial. Price based on observed savings and model cost per processed candidate. The ₹299 offer is a test, not a promise of profitable pricing. Count actual cost per request including document parsing and retries; cap aggregate spend and revise the quota before opening to the public.

Use manual pilot activation initially with a legitimate payment method; only activate after verified cleared payment. Do not store card or UPI credentials. After evidence that buyers will renew, integrate Razorpay's supported checkout and signed, idempotent webhooks. Update entitlement from verified server-side payment events and test duplicate delivery, failed or expired subscriptions and refunds.

## 13. Using Codex

Add this file as docs/BUILD_PLAN.md and put the accompanying AGENTS.md in the repository root. Use one branch/PR per milestone, with commit diffs that you can review. Start with Phase 1; subsequent prompts reference the next phase and its exit checks. Let Codex run tests and inspect errors. Before merging, personally inspect migrations, auth scopes, AI prompt/schema, request limits, export safety and known limitations. Do not ask it to generate the entire product in one unreviewed task.

### Kickoff prompt

> Read AGENTS.md and docs/BUILD_PLAN.md completely. Implement Phase 1 only. First inspect the repository and identify compatible dependency versions. Establish the feature-based Next.js TypeScript structure and create an initial protected dashboard shell, Prisma/PostgreSQL migrations and Better Auth Google sign-in. Set up environment examples, scripts and CI. Add foundation tests, run lint/typecheck/test/build and record actual results. Mock external calls only in tests. If external credentials are missing, finish independent work and document exactly which live checks remain. Show the resulting folder structure and changes, and leave later phases untouched.

### Subsequent phase prompt

> Read AGENTS.md, docs/BUILD_PLAN.md and the current implementation. Implement Phase [N] only, satisfying its exit checks and relevant requirements. Reuse existing conventions. Add/update tests for the feature and regression risks, run affected checks and a production build, and report changes, failures, limitations and any justified specification deviations. Keep scope focused and do not silently mark incomplete work as done.

## 14. Reference docs

- Next.js project organization: https://nextjs.org/docs/app/getting-started/project-structure
- Better Auth Next.js integration: https://www.better-auth.com/docs/integrations/next
- Better Auth Prisma compatibility: https://www.better-auth.com/docs/adapters/prisma
- Gemini structured outputs: https://ai.google.dev/gemini-api/docs/structured-output
- Prisma transactions: https://www.prisma.io/docs/orm/prisma-client/queries/transactions
- Vercel functions limits: https://vercel.com/docs/functions/limitations

Confirm actual SDK and deployment settings against installed versions when implementing.
