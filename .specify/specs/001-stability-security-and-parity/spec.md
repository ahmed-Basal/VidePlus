# Feature Specification: Stability, Security Hardening, CI/CD & Cross-Platform Parity

- **Spec ID**: `001-stability-security-and-parity`
- **Priority**: `P0`
- **Status**: `Implemented`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN) | CI/CD`

---

## 1. Problem Statement & Business Value

A full-stack audit of the `000-platform-baseline` revealed concrete runtime bugs, security/concurrency vulnerabilities, broken Expo Web behaviors, CI/CD blind spots, and Web↔Mobile parity gaps where backend endpoints exist but are unwired or inconsistently exposed. Fixing these P0 items first hardens production reliability before adding new surface area.

---

## 2. User Stories & Acceptance Criteria

### US1 — Backend Reliability, Data Integrity & Security Hardening
**As a** platform operator,
**I want** user/video deletion, rate limiting, token rotation, local media serving, and `/health` probes to be rock-solid and abuse-resistant,
**So that** production requests never hit 500 FK errors, rate-limit bypasses, or silent data/blob leaks.

**Acceptance Criteria**:
- **Given** a user who owns videos watched or saved in other users' playlists, **When** an Admin calls `DELETE /api/admin/users/{id}`, **Then** all dependent `WatchHistories`, `PlaylistVideos`, `Playlists`, `Comments`, `LikesDislikes`, `Subscriptions`, `Notifications`, `RefreshTokens`, `Channel`, HLS folders, and user row are deleted atomically inside a transaction (`200 OK`, zero FK errors).
- **Given** a deleted video, **When** `DELETE /api/videos/{id}` succeeds, **Then** associated uploaded video/thumbnail blobs in Azure Blob / Cloudinary / local storage and stale `/watch/{id}` notifications are cleaned up.
- **Given** an attacker forging `X-Forwarded-For` headers, **When** hitting rate-limited endpoints, **Then** rate limits still trigger properly because `ForwardedHeaders` restricts trusted proxies and every mutation/refresh/interaction/notification endpoint has an explicit rate-limit policy.
- **Given** a revoked refresh token replayed by a client, **When** `POST /api/auth/refresh` is called, **Then** the entire token family for that session is revoked and `401 Unauthorized` is returned.
- **Given** local file storage mode, **When** a thumbnail or `.webm`/`.mov` video is requested, **Then** `UseStaticFiles()` serves `/uploads/*` and `/stream` sets the accurate MIME type based on file extension.
- **Given** SQL Server is unreachable, **When** `GET /health` is called, **Then** it probes DB connectivity and returns `503 Service Unavailable` with diagnostic status.

### US2 — Web Frontend Bug Fixes, RBAC Parity & Responsive Navigation
**As a** Web user (Guest, Creator, Moderator, or Admin),
**I want** full navigation on tablets/laptops, working local thumbnails, fresh cache after edits, and full UI access to Moderator comment deletion, Studio pagination, and Admin Email Testing,
**So that** no workflow is silently broken or hidden on Web.

**Acceptance Criteria**:
- **Given** a viewport between `768px` and `1279px`, **When** signed in, **Then** `Subscriptions`, `History`, and `Playlists` are accessible via the Navbar or drawer with zero dead zones.
- **Given** a Moderator or Video Owner on `/watch`, **When** viewing another user's comment, **Then** the delete button is visible and functional (matching backend RBAC).
- **Given** a Creator with >10 videos on `/studio`, **When** browsing My Videos, **Then** pagination controls load all pages cleanly and editing/creating/deleting a video immediately invalidates `["videos"]`, `["video", id]`, and `["channel", "me"]`.
- **Given** a Guest visiting `/studio/upload` or `/studio/edit`, **Then** an auth guard prompts sign-in immediately rather than letting them fill out the form.
- **Given** an Admin on `/admin`, **Then** an **Email Delivery Test** tab calls `POST /api/admin/email/test` and displays provider status from `GET /health`.
- **Given** `frontend/server.mjs` receives malformed `Host` headers or sibling path traversal probes, **Then** it rejects safely without crashing.

### US3 — Mobile Bug Fixes, Expo Web Compatibility & Parity
**As a** Mobile or Expo Web demo user,
**I want** delete confirmations, media uploads, backend switching, email verification, Admin category renaming, and HLS upgrades to work cleanly on both Android and Web,
**So that** the live Expo Web demo and Android APK are completely functional.

**Acceptance Criteria**:
- **Given** a user on Expo Web (`Platform.OS === 'web'`), **When** deleting a video, playlist, comment, history, or user, **Then** a cross-platform confirmation modal (not a no-op `Alert.alert`) prompts and executes the deletion.
- **Given** a user uploading a video/thumbnail on Expo Web, **When** submitting `VideoForm`, **Then** `uploadMediaWithProgress` fetches/appends a real `Blob`/`File` instead of an RN `{ uri }` object.
- **Given** a user switching Backend Server in Library settings, **When** applying a new URL, **Then** auth tokens, Redux auth/notification state, RTK Query cache, and MobX `watchQueueStore` are all atomically cleared.
- **Given** an Admin on Mobile `/admin`, **When** viewing Categories, **Then** inline category rename (`PUT /api/admin/categories/{id}`) works, category delete asks for confirmation, and self-demotion from `Admin` is disabled in the UI.
- **Given** a Mobile user watching a processing video, **Then** `useGetHlsStatusQuery` polls until `Ready`/`Direct`, and navigating to a related video resets `lastSavedProgressRef`.

### US4 — CI/CD Gating, Persistent APK Signing & Accurate Docs
**As a** maintainer,
**I want** PR checks for all 3 layers, Playwright E2E in CI, persistent Android APK signing, and consistent documentation,
**So that** regressions never reach production and Android users can upgrade APKs in-place.

**Acceptance Criteria**:
- PRs run `dotnet test`, `frontend` lint + build + Playwright E2E, and `mobile` typecheck + lint + Jest.
- `deploy-azure.yml` uses path filters so `mobile/`-only or `docs/`-only commits do not redeploy Azure.
- `build-android-apk.yml` signs release APKs with a persistent keystore from GitHub Secrets and replaces global `usesCleartextTraffic="true"` with a scoped `network_security_config.xml`.
- `README.md`, `mobile/README.md`, and `mobile/AGENTS.md` reflect accurate test counts (15 xUnit, 8 Playwright, 12+1 Mobile Jest), paths (`mobile/app/`), and workflows.

---

## 3. Functional Requirements

- **FR-001**: Add EF Core Migrations baseline & synchronize missing FKs (`WatchHistories`, `PlaylistVideos`, `Comments.VideoId`, `LikesDislikes`, `Subscriptions`, `Playlists`, `RefreshTokens`, `Notifications`) and indexes (`Comments.VideoId`, `LikesDislikes.VideoId`, `Videos.CreatedAt`, `Videos.Views`, `RefreshTokens.ExpiresAtUtc`, unique `Channels.AppUserId`, unique `Categories.Name`, filtered unique Watch Later per user).
- **FR-002**: Apply rate-limiting policies to `refresh`, `logout`, `like`, `comments`, `channels/me`, `subscribe`, `notifications/*`, and `admin/*`; add max-length validation on `Comment.Content` (2000), `Channel.Name` (100), `Channel.About` (1000), `Category.Name` (60).
- **FR-003**: Fix `UpdateVideoAsync` (`CategoryId` validation), `UpdateCategoryAsync` (duplicate check), `DeleteUserAsync` (transactional cascade), `DeleteVideoAsync` (blob cleanup), `HlsTranscodingService` (kill on timeout, startup recovery of stuck `Processing` rows, stop redirecting unread stdout), and open-redirect allowlist on `/stream`.
- **FR-004**: Enable ASP.NET Identity account lockout (`LockoutOnFailure`) + demo-seeding env flag (`SeedDemoAccounts` off by default in strict prod; `NEXT_PUBLIC_ENABLE_DEMO_LOGIN` / `EXPO_PUBLIC_ENABLE_DEMO_LOGIN` flag on clients).
- **FR-005**: Add `app.UseStaticFiles()` and MIME detection map in `MediaStorageService`; resolve thumbnails via `resolveApiUrl()` across all Web components and add a real fallback placeholder asset.
- **FR-006**: Add missing Web error states (`isError`) on `/subscriptions`, `/history`, `/playlists`, `/studio`, `/admin`, replace silent deletes / `window.confirm` with an accessible `<ConfirmDialog>`, sync Navbar search with `?search=`, fix Watch HLS resume reset + `Hls.Events.ERROR` fallback + Save modal Escape/backdrop close, and remove committed `.mp4` test artifact from git.
- **FR-007**: Remove unused `react-native-reanimated` & `react-native-worklets` (or justify/wire them in Spec `004`), fix `VideoForm` edit `sourceMode` init, refetch `getMe` after mobile email verification, and surface error toasts on all mobile mutation catches.

## 4. Non-Functional Requirements

- **NFR-001 (Security)**: Zero high-severity rate-limit bypass, open redirect, path traversal, or unauthenticated studio routes.
- **NFR-002 (Performance)**: Eliminate N+1 role queries in `GET /api/admin/users` (use single JOIN query + pagination) and batch subscriber notifications/emails cleanly.
- **NFR-003 (Reliability)**: Refresh token reuse revokes the entire token family; concurrent check-then-insert operations handle `DbUpdateException` cleanly without returning `500`.

## 5. Out of Scope

- New product domains (Public Channels, Threaded Comments, Video Visibility, Reporting, Push Notifications) — covered in Specs `002`–`006`.
