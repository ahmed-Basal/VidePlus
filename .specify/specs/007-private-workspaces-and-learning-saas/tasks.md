# Implementation Tasks: Multi-Tenant Private Workspaces & Learning SaaS

- **Spec**: `./spec.md`
- **Plan**: `./plan.md`
- **Legend**: `[P]` = Can run in parallel with adjacent `[P]` tasks · `[USn]` = Maps to User Story `n`

---

## Phase 1 — Backend, Schema & Security Foundation

- [x] **T117** `[P1]` `[Backend]` [US1] Add `Workspace`, `WorkspaceMember`, `WorkspaceInvite` entities and extend `Video`, `Playlist`, `PlaylistVideo`, `WatchHistory` in `Entities.cs` and `AppDbContext.cs`
- [x] **T118** `[P1]` `[Backend]` [US1] Generate `Phase7PrivateWorkspacesSaaS` EF Core migration, update `DatabaseInitializer.EnsureSchemaAsync` + demo workspace seed, and update `UserDeletionHelper.cs`
- [x] **T119** `[P1]` `[Backend]` [US2] Implement private container (`PublicAccessType.None`) + `private://videos/` local storage + Azure User Delegation SAS helper in `MediaStorageService.cs`
- [x] **T120** `[P1]` `[Backend]` [US2] Implement `PlaybackTokenService.cs` (HMAC-SHA256) and `WorkspaceAccessHelper.cs` (tenant isolation & `404` anti-enumeration)
- [x] **T121** `[P1]` `[Backend]` [US1][US2] Enforce `Visibility == "Public"` filtering, `POST /api/videos/{id}/playback-grant`, signed `/stream` & `/hls`, and atomic workspace quota reservation across `VideoEndpoints`, `ChannelEndpoints`, `InteractionEndpoints`, `HistoryEndpoints`, and `PlaylistEndpoints`
- [x] **T122** `[P1]` `[Backend]` [US3][US4] Implement `Features/Workspaces/WorkspaceEndpoints.cs` (workspace CRUD, member management, SHA-256 atomic invites + email, ordered courses, progress report, formula-safe CSV export) and upgrade `HistoryEndpoints.cs` completion tracking (`>= 90%`)
- [x] **T123** `[P1]` `[Backend]` Add comprehensive xUnit + `WebApplicationFactory` integration tests in `backend/tests/VidPulse.Tests/WorkspaceSaaSTests.cs`

## Phase 2 — Web Frontend (`frontend/`)

- [x] **T124** `[P1]` `[Web]` Update `frontend/src/lib/types.ts`, `frontend/src/lib/api.ts` (workspace upload + CSV download + route normalization), `frontend/server.mjs`, `staticwebapp.config.json`, and `Navbar.tsx`
- [x] **T125** `[P1]` `[Web]` Build `/workspaces` (`workspaces/page.tsx`) and `/workspace` (`workspace/page.tsx` + `WorkspaceClient.tsx` with Lessons, Courses & Progress + CSV export, Members & Invites, and Settings tabs)
- [x] **T126** `[P1]` `[Web]` Build `/invite` (`invite/page.tsx`) with login-redirect preservation and atomic invite acceptance
- [x] **T127** `[P1]` `[Web]` Upgrade `VideoForm.tsx` (visibility & workspace selector + quota-aware upload) and `WatchClient.tsx` (signed playback grant + dynamic watermark + completion badge)

## Phase 3 — End-to-End Verification & Documentation

- [x] **T128** `[P1]` `[CI/CD]` Add Playwright E2E Test 10 (`frontend/e2e/vidpulse.spec.ts`) verifying workspace creation, invite flow, private upload, tenant isolation, signed stream + watermark, course progress, and CSV export
- [x] **T129** `[P1]` `[CI/CD]` Verify full-stack local E2E run (`dotnet test`, `frontend` build + `npx playwright test`, `mobile` typecheck + `npm test`)
- [x] **T130** `[P1]` `[CI/CD]` Sync `.specify/README.md`, `.specify/tasks.md`, `.specify/specs/000-platform-baseline/`, and root `README.md`
