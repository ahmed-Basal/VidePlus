# Feature Specification: Multi-Tenant Private Workspaces & Learning SaaS

- **Spec ID**: `007-private-workspaces-and-learning-saas`
- **Priority**: `P1`
- **Status**: `Implemented`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | CI/CD`

---

## 1. Problem Statement & Business Value

VidPulse currently operates only as a public video-sharing platform where every uploaded video is globally discoverable and stored in a publicly readable Azure Blob container (`PublicAccessType.Blob`). For B2B teams, academies, and training organizations, this blocks real-world commercial adoption: companies cannot host confidential onboarding, paid courses, or internal training without tenant isolation, invite-only access control, storage quotas, signed playback URLs, and learner completion tracking.

By introducing **Private Workspaces**, **Private Blob Containers + Short-Lived Signed Playback Grants**, **Atomic Invites & Storage Quotas**, and **Ordered Courses with Compliance Progress & CSV Export**, VidPulse evolves from a public YouTube clone into a **Multi-Tenant Video Hosting & Private Learning SaaS** while preserving 100% backwards compatibility with existing public channels and `$0/month` Azure Free Tier hosting.

---

## 2. User Stories & Acceptance Criteria

### US1 — Private Workspaces & Strict Tenant Isolation (Priority: P1)
**As a** Workspace Owner or Instructor,
**I want to** create a private workspace and publish `WorkspaceOnly` videos,
**So that** only active workspace members can discover or watch those lessons.

**Acceptance Criteria**:
- **Given** a `WorkspaceOnly` video exists in Workspace A, **When** a Guest or non-member queries `/api/videos`, `/api/videos/trending`, `/api/search/suggestions`, `/api/channels/{id}/videos`, or `RelatedVideos`, **Then** the private video MUST NOT appear.
- **Given** a Guest or non-member requests `GET /api/videos/{privateId}`, `GET /api/videos/{privateId}/comments`, `POST /api/videos/{privateId}/like`, `POST /api/videos/{privateId}/playback-grant`, or `POST /api/history/{privateId}`, **Then** the API returns `404 Not Found` (preventing ID enumeration) and does NOT increment `Views`.

### US2 — Private Azure Blob Storage, Signed Playback & Dynamic Watermark (Priority: P1)
**As a** Workspace Owner,
**I want** private videos stored in a non-public container and streamed only via short-lived signed grants with a user watermark,
**So that** raw video URLs cannot be shared or hotlinked outside authorized sessions.

**Acceptance Criteria**:
- **Given** a private video is uploaded to a workspace, **When** Azure Blob is configured, **Then** it is stored in `vidpulse-private-videos` (`PublicAccessType.None`); locally, it is stored outside `wwwroot/` (`private_uploads/videos/`) so static file middleware returns `404`.
- **Given** an unauthenticated or tampered request to `GET /api/videos/{privateId}/stream` or `/hls/{fileName}`, **When** `sig`/`exp` is missing, invalid, expired, or forged for a different `videoId`, **Then** the API returns `403 Forbidden`.
- **Given** an active workspace member calls `POST /api/videos/{privateId}/playback-grant`, **When** authorized, **Then** the API returns a 10-minute signed `streamUrl` (plus optional Azure User Delegation SAS URL) and `watermarkText` (`<email> • VidPulse`) rendered as a non-interactive overlay on the player.

### US3 — Atomic Invites, Email Domain Auto-Match & Storage Quotas (Priority: P1)
**As a** Workspace Owner,
**I want** to issue expiring, use-limited invite links and enforce per-workspace storage quotas,
**So that** onboarding is controlled and cloud storage costs stay bounded.

**Acceptance Criteria**:
- **Given** an invite with `MaxUses = 1`, **When** two users attempt to accept it, **Then** the first succeeds atomically and the second receives `409 Conflict`.
- **Given** an invite restricted to `InvitedEmail` or a workspace with `AllowedEmailDomain`, **When** a user with a non-matching email attempts to accept, **Then** the API returns `403 Forbidden`.
- **Given** a workspace at or near `StorageQuotaBytes`, **When** a member uploads a file exceeding remaining quota, **Then** the API rejects the upload before storing the blob; deleting a workspace video reclaims `UsedStorageBytes`.

### US4 — Ordered Courses, Lesson Completion & Compliance CSV Export (Priority: P1)
**As an** Instructor or HR/Training Admin,
**I want** to organize workspace lessons into ordered courses and track/export learner completion,
**So that** I can verify training compliance.

**Acceptance Criteria**:
- **Given** a learner reports `>= 90%` watch progress via `POST /api/history/{videoId}`, **When** saved, **Then** `WatchHistories.IsCompleted` becomes `true` (sticky) with `CompletedAtUtc`.
- **Given** an Owner/Instructor requests `GET /api/workspaces/{id}/courses/{courseId}/progress` or `.../export`, **When** authorized, **Then** they receive per-member completion percentages and a formula-injection-safe RFC-4180 CSV download; Learners receive `403 Forbidden`.

---

## 3. Functional Requirements

- **FR-001**: System MUST support `Workspaces`, `WorkspaceMembers` (`Owner | Instructor | Learner`), and `WorkspaceInvites` (SHA-256 hashed tokens, `MaxUses`, `ExpiresAtUtc`, `RevokedAtUtc`).
- **FR-002**: System MUST support `Video.Visibility` (`Public`, `WorkspaceOnly`, `Unlisted`), `Video.WorkspaceId`, and `Video.FileSizeBytes`.
- **FR-003**: System MUST enforce tenant isolation (`404`) across all public feeds, search, channel listings, interactions, playlists, history, and watch endpoints.
- **FR-004**: System MUST store private video uploads in a non-public container/directory and require HMAC-SHA256 signed playback grants (`POST /api/videos/{id}/playback-grant`) or Azure User Delegation SAS URLs for streaming.
- **FR-005**: System MUST enforce atomic storage quota checks on workspace uploads and reclaim quota on deletion.
- **FR-006**: System MUST support ordered workspace courses (`Playlist.IsCourse = true`, `PlaylistVideo.SortOrder`), `>= 90%` completion tracking in `WatchHistory`, and CSV progress export.
- **FR-007**: Web frontend MUST provide `/workspaces`, `/workspace?id=`, `/invite?token=`, workspace-aware upload in `VideoForm`, and signed playback + dynamic watermark in `WatchClient`, all compatible with Next.js `output: "export"` + `server.mjs`.

## 4. Non-Functional Requirements

- **NFR-001 (Security / RBAC)**: Constant-time HMAC verification (`CryptographicOperations.FixedTimeEquals`), `404` anti-enumeration for unauthorized private resources, CSV formula-injection neutralization (`'`), and rate limiting on invite acceptance and playback grants.
- **NFR-002 ($0/mo Azure Compatibility)**: Zero extra Azure paid services required; works on `App Service F1` + `Azure SQL Serverless` + `Azure Blob` (with `DefaultAzureCredential` User Delegation SAS when available) and falls back cleanly in local/SQLite environments.
- **NFR-003 (Backwards Compatibility)**: Existing public videos, channels, playlists, and all 26 backend + 9 Web E2E + 14 Mobile Jest tests MUST continue passing without modification.

## 5. Edge Cases & Out of Scope

- **Edge Cases**:
  - Concurrent invite acceptance on `MaxUses = 1` resolved via atomic `ExecuteUpdateAsync`.
  - Repeat invite acceptance by an existing active member returns `200 OK` idempotently without consuming `UsedCount`.
  - Removing or demoting the last `Owner` of a workspace is blocked (`400 Bad Request`).
  - Failed private upload rolls back reserved `UsedStorageBytes`.
- **Out of Scope**:
  - Real payment gateway billing (Stripe/Paymob) — `PlanTier` and `StorageQuotaBytes` are modeled for future billing integration.
  - Mobile native UI screens for Workspaces (API contracts are ready; Mobile UI deferred to a follow-up spec).

## 6. Success Metrics & Verification

- Backend `xUnit` + `WebApplicationFactory` integration tests covering tenant isolation, signed stream security, atomic invites, quota enforcement, completion tracking, and CSV sanitization.
- Frontend `npm run typecheck && npm run build` static export verification + Playwright E2E full-stack workflow test.
