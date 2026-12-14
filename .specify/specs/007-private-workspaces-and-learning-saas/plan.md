# Technical Implementation Plan: Multi-Tenant Private Workspaces & Learning SaaS

- **Spec Reference**: `./spec.md`
- **Status**: `Approved`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Uses existing App Service F1, Azure SQL Serverless, Azure Blob (`PublicAccessType.None` container), and static Next.js export + `server.mjs`. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | New `Features/Workspaces/WorkspaceEndpoints.cs` implements `IEndpoint`; EF Core migration + idempotent `DatabaseInitializer.EnsureSchemaAsync` + `UserDeletionHelper` updated; atomic `ExecuteUpdateAsync` for quotas & invites. |
| Art. III — Security, Auth & Rate Limits | PASS | HMAC-SHA256 signed playback URLs (`FixedTimeEquals`), `404` anti-enumeration, SHA-256 invite tokens, private local uploads stored outside `wwwroot/`, rate-limited endpoints. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Query-param routes (`/workspace?id=`, `/invite?token=`) + clean-path rewrites in `server.mjs` and `staticwebapp.config.json`; accessible tabs & `<ConfirmDialog>`. |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | Backwards-compatible DTO extensions; mobile test suite verified for zero regressions. |
| Art. VI — Cross-Platform Parity | PASS | API-first design with shared TypeScript contracts in `frontend/src/lib/types.ts`. |
| Art. VII — Testing & CI/CD Gates | PASS | Comprehensive `WorkspaceSaaSTests.cs` (xUnit) + Playwright E2E test 10 in `frontend/e2e/vidpulse.spec.ts`. |

---

## 2. Architecture & Component Design

### Backend (`backend/src/VidPulse.Api/`)
- **Vertical Slice added**: `Features/Workspaces/WorkspaceEndpoints.cs` (`IEndpoint`).
- **Modified Slices**: `Features/Videos/VideoEndpoints.cs`, `Features/Channels/ChannelEndpoints.cs`, `Features/Interactions/InteractionEndpoints.cs`, `Features/History/HistoryEndpoints.cs`, `Features/Playlists/PlaylistEndpoints.cs`.
- **Common & Infrastructure**:
  - `Common/WorkspaceAccessHelper.cs` — centralized tenant membership & video visibility authorization.
  - `Infrastructure/Streaming/PlaybackTokenService.cs` — HMAC-SHA256 signed stream token generator/validator.
  - `Infrastructure/Storage/MediaStorageService.cs` — `vidpulse-private-videos` (`PublicAccessType.None`), `private://videos/` local storage outside `wwwroot/`, and `TryCreateBlobReadSasUrlAsync`.

### Data Model & Schema Changes
- **New Tables**: `Workspaces`, `WorkspaceMembers`, `WorkspaceInvites`.
- **Extended Columns**:
  - `videos`: `Visibility`, `WorkspaceId`, `FileSizeBytes`.
  - `Playlists`: `WorkspaceId`, `IsCourse`, `Description`.
  - `PlaylistVideos`: `SortOrder`.
  - `WatchHistories`: `MaxWatchedSeconds`, `TotalWatchedSeconds`, `IsCompleted`, `CompletedAtUtc`.
- **Backwards-compatible migration**: `Phase7PrivateWorkspacesSaaS` EF migration + idempotent `OBJECT_ID`/`COL_LENGTH` checks in `DatabaseInitializer.EnsureSchemaAsync`.

### API Contracts
| Method | Route | Auth / Role | Rate Limit | Request DTO | Response DTO |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/workspaces` | Authenticated | `mutations` | `CreateWorkspaceRequest` | `WorkspaceSummaryDto` |
| `GET` | `/api/workspaces` | Authenticated | — | — | `WorkspaceSummaryDto[]` |
| `GET` | `/api/workspaces/{id}` | Workspace Member | — | — | `WorkspaceDetailDto` |
| `PUT` / `DELETE` | `/api/workspaces/{id}` | Owner / Admin | `mutations` | `UpdateWorkspaceRequest` | Summary / `{ success }` |
| `GET` / `PUT` / `DELETE` | `/api/workspaces/{id}/members...` | Owner / Instructor | `mutations` | `UpdateMemberRoleRequest` | Member list / `{ success }` |
| `POST` / `GET` / `DELETE` | `/api/workspaces/{id}/invites...` | Owner / Instructor | `mutations` | `CreateInviteRequest` | `WorkspaceInviteDto` |
| `POST` | `/api/workspaces/invites/accept` | Authenticated | `auth` | `AcceptInviteRequest` | `WorkspaceSummaryDto` |
| `POST` | `/api/workspaces/{id}/courses` | Owner / Instructor | `mutations` | `CreateCourseRequest` | `WorkspaceCourseDto` |
| `POST` / `DELETE` | `/api/workspaces/{id}/courses/{courseId}/videos...` | Owner / Instructor | `mutations` | `AddCourseVideoRequest` | `{ success }` |
| `GET` | `/api/workspaces/{id}/courses/{courseId}/progress` | Owner / Instructor | — | — | `CourseProgressReportDto` |
| `GET` | `/api/workspaces/{id}/courses/{courseId}/progress/export` | Owner / Instructor | — | — | `text/csv` |
| `POST` | `/api/videos/{id}/playback-grant` | Active Member | `mutations` | — | `PlaybackGrantDto` |

### Web Frontend (`frontend/src/`)
- Pages: `/workspaces`, `/workspace` (`WorkspaceClient.tsx`), `/invite`.
- Updated Components: `Navbar.tsx`, `VideoForm.tsx`, `WatchClient.tsx` (signed playback + dynamic watermark + completion badge).
- Rewrites: `/workspace/*` and `/invite/*` in `frontend/server.mjs` and `frontend/public/staticwebapp.config.json`.

---

## 3. Risks, Failure Modes & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| SQL Server multiple cascade paths | Migration / runtime failure | Use `DeleteBehavior.Restrict`/`NoAction` on `Video.WorkspaceId`, `Playlist.WorkspaceId`, and `WorkspaceInvite.CreatedByUserId`; handle cleanup explicitly in `WorkspaceEndpoints` and `UserDeletionHelper`. |
| Raw private video URL leaked in DTO or static files | Unauthorized access | Mask `VideoUrl` in `VideoDetailDto` when `RequiresPlaybackGrant == true`; store local private files in `ContentRoot/private_uploads/` outside `wwwroot/`. |
| Race condition on invite `MaxUses` or `StorageQuotaBytes` | Over-allocation | Atomic `ExecuteUpdateAsync` with conditional `WHERE` predicates. |

---

## 4. Verification Strategy

- **Backend**: `$env:DOTNET_ROLL_FORWARD = 'Major'; dotnet test backend/VidPulse.slnx -c Release`
- **Web**: `cd frontend; npm run typecheck; npm run build; npx playwright test`
- **Mobile**: `cd mobile; npm run typecheck; npm test`
