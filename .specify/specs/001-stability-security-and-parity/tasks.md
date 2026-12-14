# Implementation Tasks: Stability, Security Hardening, CI/CD & Cross-Platform Parity

- **Spec**: `./spec.md` · **Plan**: `./plan.md`

---

## Phase 1 — Backend Data Integrity, Security & Bug Fixes

- [ ] **T001** [US1] Introduce EF Core Migrations baseline + hardening migration (missing FKs, missing indexes, unique `Channels.AppUserId`, unique `Categories.Name`, filtered unique Watch Later, `RefreshTokens.FamilyId`) with idempotent orphan cleanup
- [ ] **T002** [US1] Fix `DeleteUserAsync` transactional cleanup (`WatchHistories`, `PlaylistVideos`, `Playlists`, HLS dirs, blobs) and paginate `GET /api/admin/users` without N+1 `GetRolesAsync` in `AdminEndpoints.cs`
- [ ] **T003** [US1] Fix `DeleteVideoAsync` blob/notification cleanup, `UpdateVideoAsync` `CategoryId` check, `UpdateCategoryAsync` duplicate check, and `/stream` redirect allowlist
- [ ] **T004** [US1] Harden `Program.cs` & `AuthEndpoints.cs`: `UseStaticFiles()`, real DB `/health` probe, `ForwardedHeaders` limit, rate-limit policies on all write/SSE endpoints, Identity lockout, refresh-token family reuse revocation, `Origin` allowlist, input max-lengths, and `RefreshTokenCleanupService`
- [ ] **T005** [P] [US1] Harden `HlsTranscodingService.cs` (startup recovery of stuck `Processing`, kill process tree on timeout, remove unread stdout redirect) & `MediaStorageService.cs` (accurate MIME map + atomic local file writes)
- [ ] **T006** [P] [US1] Remove committed `wwwroot/uploads/videos/*.mp4` artifact, gate demo seeding via config flag, and add `WebApplicationFactory` HTTP integration tests in `backend/tests/VidPulse.Tests/`

## Phase 2 — Web Frontend Fixes & Parity (`frontend/`)

- [ ] **T007** [P] [US2] Harden `frontend/server.mjs` (path traversal separator fix, `try/catch` URL parsing, stream error handlers) and align rewrites with `staticwebapp.config.json`
- [ ] **T008** [P] [US2] Add `frontend/public/placeholder-thumb.svg` and wrap all `thumbnailUrl` / `hlsManifestUrl` renders with `resolveApiUrl()` across `VideoCard`, `WatchClient`, `history`, `playlists`, `studio`
- [ ] **T009** [US2] Fix `Navbar.tsx` `768px–1279px` navigation dead zone, sync search input with `?search=`, and sync `HomeFeedClient.tsx` filters/page to URL params
- [ ] **T010** [US2] Fix `WatchClient.tsx`: Moderator & VideoOwner comment delete button, preserve playback position on HLS swap, `Hls.Events.ERROR` fallback, stop zeroing `durationSeconds`, Escape/backdrop close on Save modal
- [ ] **T011** [US2] Add auth/owner guards on `/studio/upload` & `/studio/edit`, add Studio My Videos pagination & `totalVideos`/`totalDislikes` cards, invalidate React Query caches in `VideoForm` & `studio`, and add **Email Test & Health** tab in `/admin`
- [ ] **T012** [P] [US2] Add reusable accessible `<ConfirmDialog>` + `isError` UI across `/subscriptions`, `/history`, `/playlists`, `/studio`, `/admin`, and gate demo quick-login via `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`

## Phase 3 — Mobile Fixes, Expo Web & Parity (`mobile/`)

- [ ] **T013** [P] [US3] Build cross-platform `ConfirmModal` and replace all destructive `Alert.alert` calls (`studio`, `library`, `history`, `admin`, `watch`) so Expo Web demo works
- [ ] **T014** [P] [US3] Fix `uploadMediaWithProgress` in `mobile/src/lib/uploadMedia.ts` to send real `Blob`/`File` on `Platform.OS === 'web'`
- [ ] **T015** [US3] Fix `applyServerUrl` in `library.tsx` to clear auth tokens, Redux state, RTK cache, and MobX queue; fix `verify-email.tsx` to refetch `getMe` + manual token fallback
- [ ] **T016** [US3] Wire `useUpdateCategoryMutation` rename, category delete confirmation, and self-Admin guard in `mobile/app/admin.tsx`; add Studio pagination in `studio.tsx`
- [ ] **T017** [US3] Wire `useGetHlsStatusQuery` polling in `mobile/app/watch/[id].tsx`, reset `lastSavedProgressRef` on video change, add error toasts on all mutations, fix `VideoForm` initial `sourceMode`, and remove dead styles / unused `reanimated` + `worklets` packages

## Phase 4 — CI/CD, Testing & Documentation Alignment

- [ ] **T018** [US4] Add `.github/workflows/ci-pr.yml` (Backend xUnit, Frontend lint/build/Playwright E2E, Mobile typecheck/ESLint/Jest) and add `paths:` filters to `deploy-azure.yml`
- [ ] **T019** [P] [US4] Update `build-android-apk.yml` to use persistent GitHub Secret keystore & scoped `network_security_config.xml`; add `-IncludeMobile` option to `dev.ps1`
- [ ] **T020** [P] [US4] Update `README.md`, `mobile/README.md`, and `mobile/AGENTS.md` to fix test count mismatches, `mobile/app/` paths, workflow list, and remove unimplemented double-tap claim
