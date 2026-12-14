# Feature Specification: Playlists Pro, Content Reporting & Trust/Safety Moderation

- **Spec ID**: `005-playlists-pro-and-moderation`
- **Priority**: `P2`
- **Status**: `Planned`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN)`

---

## 1. Problem Statement & Business Value

1. **Playlists** currently cannot be renamed, described, reordered, shared publicly, or played sequentially ("Play All").
2. **Moderation & Safety** is severely underbuilt: the `Moderator` role exists in the database and demo accounts (`mary`), yet has **zero dedicated UI** and only permits deleting comments via API. There is no user content reporting, no moderation queue, no user suspension/banning, no admin platform stats dashboard, and no admin audit log.

---

## 2. User Stories & Acceptance Criteria

### US1 — Playlists Pro (Edit, Reorder, Visibility & Play All)
**As a** viewer or creator,
**I want to** edit playlist titles/descriptions, reorder videos, mark playlists `Public` or `Unlisted` for sharing, and click **Play All** to play through the entire playlist continuously,
**So that** playlists work like curated collections rather than static bookmarks.

**Acceptance Criteria**:
- **Given** a custom playlist, **When** editing via `PUT /api/playlists/{id}`, **Then** name, description, and visibility (`Private` / `Unlisted` / `Public`) update cleanly (Watch Later remains `Private` and non-renamable).
- **Given** a playlist with multiple videos, **When** reordering via drag-and-drop (Web) or move up/down (Mobile) calling `PUT /api/playlists/{id}/reorder`, **Then** `PlaylistVideos.Position` persists and renders in that exact order.
- **Given** a `Public` or `Unlisted` playlist URL (`/playlist/{id}`), **When** visited by another user or guest, **Then** they can view and click **Play All** (loading items into the Web/Mobile Watch Queue and starting `/watch?id={first}&list={playlistId}`).
- **Given** a creator's public Channel page (`002`), **Then** their `Public` playlists appear in the channel's **Playlists** tab.

### US2 — User Content Reporting (Videos, Comments & Channels)
**As a** signed-in user,
**I want to** report abusive videos, spam comments, or violating channels with a reason category and optional details,
**So that** moderators can review and act on harmful content.

**Acceptance Criteria**:
- **Given** any video, comment, or channel, **When** clicking **Report** and submitting `POST /api/reports` (`targetType`, `targetId`, `reason`, `details`), **Then** a deduplicated pending report is created (`409` or idempotent message if the same user already has an open report on that target).

### US3 — Moderator Queue, User Suspension & Admin Audit Trail
**As a** Moderator or Admin,
**I want** a `/moderation` console to review open reports, resolve/dismiss them, remove offending content, suspend/ban repeat offenders, view platform-wide metrics, and inspect an immutable audit log,
**So that** the `Moderator` role has real operational purpose and every administrative action is accountable.

**Acceptance Criteria**:
- **Given** a `Moderator` or `Admin`, **When** opening `/moderation` (Web) or Library → Moderation (Mobile), **Then** they see pending reports filterable by `Status` (`Pending`/`Resolved`/`Dismissed`) and `TargetType`, with one-click actions: **Dismiss**, **Remove Content**, or (Admin/Mod) **Suspend User** (24h / 7d / 30d / Permanent).
- **Given** a suspended/banned user, **When** calling any authenticated endpoint or attempting login, **Then** their refresh tokens are revoked and API returns `403 Forbidden` with suspension reason & expiry.
- **Given** any Admin or Moderator mutation (role change, user delete/ban, category CRUD, report resolution, content takedown), **Then** an immutable `AuditLog` record is written and viewable by Admins in `/admin` → **Audit Logs** alongside a **Platform Overview** KPI tab.

---

## 3. Functional Requirements

- **FR-001**: Extend `Playlist` with `Description` (`nvarchar(500)`), `Visibility` (`Private` | `Unlisted` | `Public`), and `PlaylistVideo` with `Position` (`int`).
- **FR-002**: Add `ContentReports` table (`Id, ReporterUserId, TargetType, TargetId, Reason, Details, Status, ReviewedByUserId, ResolutionNote, CreatedAtUtc, ReviewedAtUtc`) and `AuditLogs` table (`Id, ActorUserId, Action, TargetType, TargetId, MetadataJson, CreatedAtUtc`).
- **FR-003**: Add `IsBanned`, `BannedUntilUtc`, `BannedReason` to `AppUser`, enforced on login, refresh, and an authorization/middleware check.
- **FR-004**: Add a new `Moderation` Vertical Slice (`Features/Moderation/ModerationEndpoints.cs`) and expand `Playlists` & `Admin` slices.

## 4. Non-Functional Requirements

- **NFR-001**: `POST /api/reports` MUST use `"mutations"` rate limiting to prevent report-flooding abuse.
- **NFR-002**: Moderators MUST NOT be able to ban/suspend Admins or other Moderators, nor access Admin-only role/email endpoints.

## 5. Out of Scope

- Automated AI video/text content scanning (keep `$0/mo` compatible; human moderation queue first).
