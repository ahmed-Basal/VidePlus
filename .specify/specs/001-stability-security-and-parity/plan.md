# Technical Implementation Plan: Stability, Security Hardening, CI/CD & Cross-Platform Parity

- **Spec Reference**: `./spec.md`
- **Status**: `Ready`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Zero extra Azure services; improves F1 stability & SQL query efficiency. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | Introduces EF Core migrations + required indexes + transactional deletes. |
| Art. III — Security, Auth & Rate Limits | PASS | Closes X-Forwarded-For bypass, open redirect, lockout, token reuse, and missing rate limits. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Fixes `server.mjs`, responsive nav, hydration flash, accessible `<ConfirmDialog>`. |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | Fixes Expo Web deletes/uploads, server-switch leak, and APK signing. |
| Art. VI — Cross-Platform Parity | PASS | Wires Admin Email Test (Web), Category Rename & HLS Poll (Mobile), Moderator comment delete (Web). |
| Art. VII — Testing & CI/CD Gates | PASS | Adds `WebApplicationFactory` tests, Playwright CI job, Mobile ESLint, and syncs docs. |

---

## 2. Architecture & Component Design

### Backend (`backend/src/VidPulse.Api/`)
- **`Program.cs`**:
  - Configure `ForwardedHeadersOptions` with explicit `ForwardLimit = 1` (Azure App Service single reverse proxy hop) instead of clearing all restrictions blindly; add `app.UseStaticFiles()`.
  - Add real DB connectivity probe (`await db.Database.CanConnectAsync()`) to `/health` returning `503` on failure.
  - Add `"notifications"` rate limit policy and wire `"mutations"` / `"auth"` onto all previously unprotected write endpoints.
  - Enable Identity lockout (`MaxFailedAccessAttempts = 5`, `DefaultLockoutTimeSpan = 10 min`).
- **`Infrastructure/Data/`**:
  - Generate initial EF Core Migration capturing current Azure SQL tables, then a hardening migration adding indexes (`Comments.VideoId`, `LikesDislikes.VideoId`, `Videos.CreatedAt`, `Videos.Views`, `RefreshTokens.ExpiresAtUtc`, unique `Channels.AppUserId`, unique `Categories.Name`, filtered unique `Playlists (AppUserId) WHERE IsWatchLater = 1`) and `RefreshTokens.FamilyId`.
  - Add `RefreshTokenCleanupService : BackgroundService` (runs every 6h to purge expired/revoked tokens older than 7 days).
  - Gate demo seeding in `DatabaseInitializer.cs` via `Security:SeedDemoAccounts` config flag.
- **`Features/`**:
  - `AuthEndpoints.cs`: Enforce `IsLockedOutAsync` / `AccessFailedAsync` in `LoginAsync`; implement token-family reuse detection on revoked token replay; queue welcome/reset emails or keep bounded timeout; reject untrusted `Origin` fallback outside `Cors:AllowedOrigins`.
  - `AdminEndpoints.cs`: Paginate `GET /api/admin/users` (`page`, `pageSize`) with single JOIN query (no N+1 `GetRolesAsync`); wrap `DeleteUserAsync` in explicit transaction cleaning `WatchHistories`, `PlaylistVideos`, `Playlists`, HLS folders, and blobs; add duplicate check in `UpdateCategoryAsync`.
  - `VideoEndpoints.cs`: Validate `CategoryId` in `UpdateVideoAsync`; delete blobs & stale notifications in `DeleteVideoAsync`; validate redirect domain allowlist in `StreamAsync`; optimize `GetByIdAsync` queries.
  - `HlsTranscodingService.cs`: On startup mark stale `HlsStatus == "Processing"` videos back to `"Queued"` or `"Direct"`; remove `RedirectStandardOutput = true`; call `proc.Kill(entireProcessTree: true)` on timeout.
  - `MediaStorageService.cs`: Map `.mp4/.webm/.mov/.mkv` MIME types accurately; use atomic write-to-temp-then-move for local SHA-256 files.

### Web Frontend (`frontend/`)
- **`frontend/server.mjs`**: Fix `fullPath.startsWith(OUT_DIR + path.sep)`, wrap `new URL(...)` in `try/catch` (`400 Bad Request`), attach stream `.on("error")` handlers.
- **`src/components/ConfirmDialog.tsx` (New)**: Accessible modal (`role="dialog"`, `aria-modal="true"`, Escape + backdrop close) replacing silent deletes & `window.confirm`.
- **`src/components/Navbar.tsx`**: Fix `768px–1279px` dead zone by showing compact links or enabling drawer button up to `xl:hidden`; sync search input with `?search=`.
- **`src/components/WatchClient.tsx`**: Allow comment delete for `user.id === c.appUserId || video.isChannelOwner || roles.includes("Moderator") || roles.includes("Admin")`; preserve playback timestamp across HLS `"Processing" → "Ready"` swap; add `Hls.Events.ERROR` fallback to `/stream`; use `resolveApiUrl()`; close Save modal on Escape/backdrop; stop clobbering `durationSeconds` on mount.
- **`src/app/studio/*` & `src/app/admin/page.tsx`**: Add auth/owner guards to `/studio/upload` & `/studio/edit`; add pagination + `totalVideos`/`totalDislikes` to `/studio`; invalidate React Query keys in `VideoForm.tsx` & `studio/page.tsx`; add **Email Test & Health** tab to `/admin`; add `isError` states everywhere; add `frontend/public/placeholder-thumb.svg`.

### Mobile App (`mobile/`)
- **`src/components/ConfirmModal.tsx` (New)**: Cross-platform confirmation dialog replacing `Alert.alert` on destructive flows so Expo Web & Native behave identically.
- **`src/lib/uploadMedia.ts`**: Detect `Platform.OS === 'web'` and fetch URI to `Blob` before `formData.append('file', blob, fileName)`.
- **`app/(tabs)/library.tsx`**: `applyServerUrl` dispatches `logoutSession()` + `watchQueueStore.clear()` before switching base URL.
- **`app/admin.tsx`**: Wire `useUpdateCategoryMutation` inline rename, confirm category delete, disable self-Admin toggle.
- **`app/watch/[id].tsx`**: Wire `useGetHlsStatusQuery` polling while `Processing`, reset `lastSavedProgressRef` on `videoId` change, add try/catch error toasts on all mutations.
- **`app/(auth)/verify-email.tsx`**: Refetch `getMe` after verification and provide manual token input fallback.
- **`src/components/VideoForm.tsx`**: Initialize `sourceMode` from `initialValues?.videoUrl` (URL mode if existing video).

### CI/CD (`.github/workflows/`)
- Create `.github/workflows/ci-pr.yml` running on `pull_request`: Backend xUnit, Frontend lint + build + Playwright E2E (against ephemeral backend/SQL or local build), Mobile typecheck + lint + Jest.
- Add `paths:` filters to `deploy-azure.yml` (`backend/**` for backend job, `frontend/**` for frontend job).
- Update `build-android-apk.yml` to decode base64 `ANDROID_KEYSTORE_BASE64` from GitHub Secrets and inject scoped `network_security_config.xml` instead of global `usesCleartextTraffic="true"`.
- Add optional `-IncludeMobile` switch to `dev.ps1`.

---

## 3. Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Adding FKs on existing Azure SQL fails due to orphan rows | Migration fails on deploy | Run idempotent orphan-cleanup `DELETE` statements before `ADD CONSTRAINT` inside the migration script. |
| Restricting `ForwardedHeaders` breaks Azure real client IP | All users share 1 rate-limit bucket | Verify `X-Forwarded-For` hop count on Azure App Service Linux (`ForwardLimit = 1`) and log resolved IP in staging. |
| Replacing `Alert.alert` misses a call site on Expo Web | Silent no-op delete | Grep entire `mobile/` for `Alert.alert` and migrate all destructive calls to `ConfirmModal`. |
