# Technical Implementation Plan: Playlists Pro, Content Reporting & Trust/Safety Moderation

- **Spec Reference**: `./spec.md`
- **Status**: `Draft`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Pure SQL tables & endpoints; zero paid moderation APIs. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | Adds `Features/Moderation/ModerationEndpoints.cs` implementing `IEndpoint`. |
| Art. III — Security, Auth & Rate Limits | PASS | Enforces role hierarchy (Mod cannot ban Admin), audit logging, and rate limits. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Adds `/moderation` and `/playlist` rewrite (`/playlist/\d+`). |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | Adds `app/moderation.tsx`, report modal, and Play All → MobX `watchQueueStore`. |
| Art. VI — Cross-Platform Parity | PASS | Full parity on Web & Mobile. |
| Art. VII — Testing & CI/CD Gates | PASS | RBAC + ban enforcement + playlist reorder tests across xUnit, Playwright & Jest. |

---

## 2. Architecture & Component Design

### Data Model & Schema Changes
- `Playlists`: add `Description` (`nvarchar(500)?`), `Visibility` (`nvarchar(20)`, default `'Private'`). Index `(AppUserId, Visibility)`.
- `PlaylistVideos`: add `Position` (`int`, default `0`) + index `(PlaylistId, Position)`.
- `ContentReports` (New): indexed on `(Status, CreatedAtUtc)` and unique filtered index `(ReporterUserId, TargetType, TargetId) WHERE Status = 'Pending'`.
- `AuditLogs` (New): indexed on `(CreatedAtUtc)` and `(ActorUserId, CreatedAtUtc)`.
- `AspNetUsers`: add `IsBanned` (`bit`), `BannedUntilUtc` (`datetime2?`), `BannedReason` (`nvarchar(300)?`).

### API Contracts
| Method | Route | Auth / Role | Rate Limit | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `PUT` | `/api/playlists/{id}` | Owner | `mutations` | `{ name, description?, visibility }` |
| `PUT` | `/api/playlists/{id}/reorder` | Owner | `mutations` | `{ videoIds: int[] }` → updates `Position` atomically |
| `GET` | `/api/playlists/{id}` | Owner or Public/Unlisted | None | Now allows non-owners when `Visibility != Private` |
| `POST` | `/api/reports` | Auth | `mutations` | `{ targetType, targetId, reason, details? }` → `201` |
| `GET` | `/api/moderation/reports` | Moderator, Admin | None | `?status=Pending&targetType=&page=1&pageSize=20` |
| `PATCH` | `/api/moderation/reports/{id}` | Moderator, Admin | `mutations` | `{ action: "dismiss"\|"remove_content"\|"suspend_user", note?, suspendDays? }` |
| `POST` | `/api/admin/users/{id}/ban` | Admin (or Mod for Users) | `mutations` | `{ reason, durationDays? }` (revokes all user refresh tokens) |
| `POST` | `/api/admin/users/{id}/unban` | Admin | `mutations` | Clears ban flags + writes `AuditLog` |
| `GET` | `/api/admin/overview` | Admin | None | Platform totals: users, videos, views, comments, open reports, storage stats |
| `GET` | `/api/admin/audit-logs` | Admin | None | `?page=1&pageSize=30&action=` → paginated `AuditLogDto[]` |

### Web & Mobile Integration
- **Web**: Upgrade `/playlists` (edit modal, visibility badge, copy share link, Play All → `useQueueStore`, up/down or drag-and-drop reorder, render `thumbnailUrl`); add `/playlist` public view + rewrite; add `<ReportModal>` on Watch & Channel; build `/moderation` console; add **Overview** & **Audit Logs** tabs + Ban/Unban button in `/admin`.
- **Mobile**: Upgrade `app/playlist/[id].tsx` (Play All → `watchQueueStore`, edit, visibility, reorder, share); add `ReportModal` on `watch/[id].tsx` & `channel/[id].tsx`; add `app/moderation.tsx` (visible in `library.tsx` for `Moderator` & `Admin`); add Overview/Audit/Ban controls in `app/admin.tsx`.
