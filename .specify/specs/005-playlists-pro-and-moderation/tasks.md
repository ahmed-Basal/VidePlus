# Implementation Tasks: Playlists Pro, Content Reporting & Trust/Safety Moderation

- **Spec**: `./spec.md` · **Plan**: `./plan.md`

---

## Phase 1 — Backend & Database

- [ ] **T001** [US1-US3] Create EF Core migration adding `Playlist.Description`/`Visibility`, `PlaylistVideo.Position`, `ContentReports`, `AuditLogs`, and `AppUser` ban columns
- [ ] **T002** [US1] Implement `PUT /api/playlists/{id}`, `PUT /api/playlists/{id}/reorder`, public/unlisted `GET /api/playlists/{id}`, and channel public playlists query
- [ ] **T003** [US2, US3] Create `Features/Moderation/ModerationEndpoints.cs` (`POST /api/reports`, `GET/PATCH /api/moderation/reports`) and `AuditLogService`
- [ ] **T004** [US3] Implement user ban/unban enforcement (login/refresh/auth guard), `GET /api/admin/overview`, and `GET /api/admin/audit-logs` in `AdminEndpoints.cs` & `AuthEndpoints.cs`
- [ ] **T005** [P] [US1-US3] Add xUnit tests for playlist reorder & visibility, report dedup, Moderator vs Admin RBAC hierarchy, banned-user rejection, and audit log writes

## Phase 2 — Web Frontend (`frontend/`)

- [ ] **T006** [US1] Upgrade `/playlists` (edit metadata, visibility, reorder, Play All → queue, thumbnail preview) and add shareable `/playlist` page + `server.mjs` rewrite
- [ ] **T007** [US2, US3] Add `<ReportModal>` on Watch/Comments/Channel, build `/moderation` console (accessible to `Moderator` & `Admin`), and add Overview, Audit Logs, and Ban/Unban to `/admin`

## Phase 3 — Mobile App (`mobile/`)

- [ ] **T008** [P] [US1-US3] Add RTK Query endpoints for playlist edit/reorder, reporting, moderation queue, ban/unban, overview, and audit logs
- [ ] **T009** [US1, US2, US3] Upgrade `playlist/[id].tsx` (Play All → MobX queue, edit, reorder, share), add `ReportModal`, build `app/moderation.tsx`, and expand `app/admin.tsx`

## Phase 4 — Verification

- [ ] **T010** Add Playwright E2E tests (Moderator report triage, Play All playlist, banned user 403) and Mobile Jest tests; update `000-platform-baseline/`
