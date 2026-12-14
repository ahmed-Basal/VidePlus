# Feature Specification: Commercial SaaS Billing, Plan/Seat Gating, Audit Logs, Tenant Governance & Branding

- **Spec ID**: `008-saas-billing-governance-and-branding`
- **Priority**: `P1`
- **Status**: `Implemented`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | CI/CD`

---

## 1. Problem Statement & Business Value

Spec `007` established Multi-Tenant Private Workspaces, signed playback grants, invites, storage quotas, and course completion tracking. However, workspaces can currently self-select paid tiers (`Team` / `Academy`) without billing verification, there is no seat-limit enforcement (`MaxSeats`), no feature gating (`402 Payment Required`), no immutable workspace audit log for B2B compliance, no Platform Admin tenant governance / kill switch, and no verifiable completion certificates, white-label branding, domain-restricted embeds, or scheduled lesson drip.

Spec `008` completes the transformation into a **Commercial B2B Video Hosting & Learning SaaS** ready for real-world customer onboarding and revenue operations.

---

## 2. User Stories & Acceptance Criteria

### US1 — Verified Billing Checkout, Idempotent Webhooks & Plan Tier Lock (Priority: P1)
**As a** Workspace Owner,
**I want to** upgrade my workspace via a verified billing checkout and webhook pipeline,
**So that** plan entitlements (`Team`, `Academy`) are granted securely and cannot be forged via profile updates.

**Acceptance Criteria**:
- **Given** a user creates a workspace, **When** created, **Then** it starts on `Free` (`500 MB`, `5` seats, `BillingStatus = "Active"`). Calling `PUT /api/workspaces/{id}` cannot upgrade `PlanTier`, `StorageQuotaBytes`, or `MaxSeats`.
- **Given** an unsigned or invalid-signature request to `POST /api/webhooks/billing`, **Then** the API returns `401 Unauthorized`.
- **Given** a valid HMAC-SHA256 signed `checkout.session.completed` webhook, **When** processed once, **Then** `PlanTier`, `StorageQuotaBytes`, `MaxSeats`, and `BillingStatus = "Active"` update inside a retriable DB transaction; **When** replayed with the same `eventId`, **Then** it returns `200 OK { alreadyProcessed = true }` idempotently.

### US2 — Seat Limits, Feature Gating & Direct-to-Azure Write SAS Uploads (Priority: P1)
**As a** SaaS Platform Operator,
**I want** strict `402 Payment Required` gates on seats and pro features, plus Direct-to-Azure Write SAS upload URLs,
**So that** Free tenants cannot bypass paid limits and large uploads scale directly to Azure Blob.

**Acceptance Criteria**:
- **Given** a `Free` workspace with `MaxSeats = 5`, **When** a 6th member accepts an invite, **Then** the API returns `402 Payment Required`.
- **Given** a `Free` workspace, **When** an Owner attempts CSV progress export, `AllowedEmailDomain`, custom branding, or `AllowedEmbedDomains`, **Then** the API returns `402 Payment Required`.
- **Given** an Owner/Instructor requests `POST /api/workspaces/{id}/uploads/sas`, **When** within quota, **Then** the API returns a short-lived Azure Blob Write SAS URL (or `ApiProxy` fallback locally).

### US3 — Immutable Workspace Audit Logs & Platform Admin Tenant Governance (Priority: P1)
**As a** Workspace Owner or Platform Admin,
**I want** immutable workspace audit logs and a Platform Tenants console with MRR metrics and a Suspend/Unsuspend kill switch,
**So that** every sensitive action is traceable and abusive or delinquent tenants can be halted immediately.

**Acceptance Criteria**:
- **Given** workspace creation, billing upgrade, invite creation, CSV export, or suspension occurs, **Then** `WorkspaceAuditLogs` records actor, action, target, details, IP, and timestamp.
- **Given** a Platform Admin suspends a workspace via `POST /api/admin/tenants/{id}/suspend`, **When** any member requests a playback grant, uploads, or accepts an invite, **Then** the API returns `403 Forbidden`.

### US4 — Verifiable Certificates, White-Label Branding, Embed CSP & Scheduled Lessons (Priority: P1)
**As a** Learner or Academy Instructor,
**I want** verifiable completion certificates, custom workspace branding, domain-restricted embeds, and scheduled lesson release dates,
**So that** academies can deliver branded, verifiable training programs.

**Acceptance Criteria**:
- **Given** a learner has `< 100%` course completion, **When** claiming a certificate, **Then** the API returns `400 Bad Request`; at `100%`, it issues an idempotent `CourseCertificate` verifiable publicly at `GET /api/certificates/{code}` and `/certificate?code=...`.
- **Given** a lesson has `PublishAtUtc` in the future, **When** a Learner requests it, **Then** the API returns `404 Not Found`; Owners/Instructors/Admins can preview it.

---

## 3. Functional Requirements
- **FR-001**: `WorkspacePlanCatalog` defining `Free` (`$0`, `500 MB`, `5` seats), `Team` (`$29`, `2 GB`, `50` seats), and `Academy` (`$99`, `10 GB`, `500` seats).
- **FR-002**: `BillingEndpoints` (`/api/billing/plans`, `/api/workspaces/{id}/billing/checkout`, `/api/webhooks/billing`) with HMAC-SHA256 verification and `ProcessedWebhookEvents` idempotency.
- **FR-003**: `WorkspaceAuditLogs`, `CourseCertificates`, `AllowedEmbedDomains` + CSP `frame-ancestors`, and `Video.PublishAtUtc`.
- **FR-004**: Platform Admin endpoints (`/api/admin/tenants`, `/suspend`, `/unsuspend`, `/plan`) and `/admin` SaaS Tenants UI tab.
- **FR-005**: Frontend `/certificate` verification page, Billing & Plan tab, Audit Logs tab, Branding & Embed Settings, and Scheduled Release picker.

## 4. Verification Strategy
- `dotnet test backend/VidPulse.slnx -c Release`
- `cd frontend; npm run typecheck; npm run build; npx playwright test`
- `cd mobile; npm run typecheck; npm test`
