# VidPulse Master Implementation Tasks (`tasks.md`)

> Single master checklist unifying **every missing feature, bug fix, security hardening item, parity gap, and CI/CD improvement** across Backend (`.NET 10`), Web (`Next.js 15`), Mobile (`Expo / React Native`), and DevOps.
> Each section links directly to its detailed Spec Kit folder (`spec.md` + `plan.md`) inside `.specify/specs/`.

**Legend**:
- Priority: `[P0]` Critical Stability/Security/Parity · `[P1]` Core YouTube Features · `[P2]` Pro, Safety, Analytics & Native
- Layer: `[Backend]` · `[Web]` · `[Mobile]` · `[CI/CD]`
- `[P]` = Safe to implement in parallel with neighboring `[P]` tasks

---

## Progress Overview

| Phase | Spec Folder | Priority | Task Range | Total Tasks |
| :--- | :--- | :---: | :---: | :---: |
| **Phase 1 — Stability, Security, CI/CD & Parity** | [`001-stability-security-and-parity`](specs/001-stability-security-and-parity/spec.md) | **P0** | `T001` – `T033` | 33 |
| **Phase 2 — Public Channels & User Accounts** | [`002-public-channels-and-user-profiles`](specs/002-public-channels-and-user-profiles/spec.md) | **P1** | `T034` – `T047` | 14 |
| **Phase 3 — Advanced Comments, Liked & Discovery** | [`003-advanced-comments-and-engagement`](specs/003-advanced-comments-and-engagement/spec.md) | **P1** | `T048` – `T063` | 16 |
| **Phase 4 — Video Lifecycle & Pro Player** | [`004-video-lifecycle-and-player-pro`](specs/004-video-lifecycle-and-player-pro/spec.md) | **P1** | `T064` – `T082` | 19 |
| **Phase 5 — Playlists Pro & Trust/Safety Moderation** | [`005-playlists-pro-and-moderation`](specs/005-playlists-pro-and-moderation/spec.md) | **P2** | `T083` – `T097` | 15 |
| **Phase 6 — Analytics, Push, Native, Theme & a11y** | [`006-analytics-notifications-and-native`](specs/006-analytics-notifications-and-native/spec.md) | **P2** | `T098` – `T116` | 19 |
| **Phase 7 — Private Workspaces & Learning SaaS** | [`007-private-workspaces-and-learning-saas`](specs/007-private-workspaces-and-learning-saas/spec.md) | **P1** | `T117` – `T130` | 14 |
| **Phase 8 — Commercial SaaS Billing, Governance & Branding** | [`008-saas-billing-governance-and-branding`](specs/008-saas-billing-governance-and-branding/spec.md) | **P1** | `T131` – `T144` | 14 |
| **Total** | | | **`T001` – `T144`** | **144** |

---

# PHASE 1 — P0: Stability, Security Hardening, CI/CD & Cross-Platform Parity
> Spec: [`001-stability-security-and-parity/spec.md`](specs/001-stability-security-and-parity/spec.md) · Plan: [`plan.md`](specs/001-stability-security-and-parity/plan.md)

### 1A. Backend — Data Integrity, Security & Reliability (`backend/`)

- [x] **T001** `[P0]` `[Backend]` Initialize **EF Core Migrations** baseline and create hardening migration eliminating schema drift between `AppDbContext.cs` and `DatabaseInitializer.cs` (add missing FKs on `WatchHistories`, `PlaylistVideos`, `Comments.VideoId`, `LikesDislikes`, `Subscriptions`, `Playlists`, `RefreshTokens`, `Notifications` with idempotent orphan cleanup)
- [x] **T002** `[P0]` `[Backend]` Add missing database indexes & uniqueness constraints: `Comments.VideoId`, `LikesDislikes.VideoId`, `Videos.CreatedAt`, `Videos.Views`, `RefreshTokens.ExpiresAtUtc`, unique `Channels.AppUserId`, unique `Categories.Name`, and filtered unique Watch Later per user (`Playlists(AppUserId) WHERE IsWatchLater = 1`)
- [x] **T003** `[P0]` `[Backend]` Fix `DELETE /api/admin/users/{id}` in `AdminEndpoints.cs` inside an explicit DB transaction to delete `WatchHistories` (user's own + others watching user's videos), `PlaylistVideos`, `Playlists`, `Comments`, `LikesDislikes`, `Subscriptions`, `Notifications`, `RefreshTokens`, `Channel`, HLS folders, and blobs (zero FK errors)
- [x] **T004** `[P0]` `[Backend]` Fix `DELETE /api/videos/{id}` in `VideoEndpoints.cs` to clean up uploaded video & thumbnail blobs from Azure Blob / Cloudinary / local `wwwroot/uploads/` plus stale `/watch/{id}` notifications
- [x] **T005** `[P0]` `[Backend]` Fix `ForwardedHeaders` in `Program.cs` (enforce `ForwardLimit = 1` instead of blindly clearing `KnownIPNetworks`/`KnownProxies`) so clients cannot spoof `X-Forwarded-For` to bypass IP rate limits
- [x] **T006** `[P0]` `[Backend]` Apply explicit rate-limiting policies across all currently unprotected endpoints: `POST /api/auth/refresh`, `POST /api/auth/logout`, `POST /api/videos/{id}/like`, `POST /api/videos/{id}/comments`, `DELETE /api/comments/{id}`, `PUT /api/channels/me`, `POST /api/channels/{id}/subscribe`, `/api/notifications/*`, and `/api/admin/*`
- [x] **T007** `[P0]` `[Backend]` Enable ASP.NET Identity **Account Lockout** (`IsLockedOutAsync` / `AccessFailedAsync` / `ResetAccessFailedCountAsync` in `AuthEndpoints.cs`) and enforce server-side max lengths (`Comment.Content <= 2000`, `Channel.Name <= 100`, `Channel.About <= 1000`, `Category.Name <= 60`)
- [x] **T008** `[P0]` `[Backend]` Implement **Refresh Token Reuse Detection** (`RefreshTokens.FamilyId` — replaying a revoked token revokes the entire token family) + add `RefreshTokenCleanupService` background job purging expired/revoked tokens
- [x] **T009** `[P0]` `[Backend]` Fix **Open Redirect** in `GET /api/videos/{id}/stream` (restrict external redirect hosts to configured storage/allowlisted origins) and reject untrusted `Origin` header fallback in `AuthEndpoints.cs`
- [x] **T010** `[P0]` `[Backend]` Enable `app.UseStaticFiles()` in `Program.cs` so local `/uploads/thumbnails/*` files stop returning `404`, and map accurate MIME types (`.mp4`, `.webm`, `.mov`, `.mkv`) + atomic temp-file writes in `MediaStorageService.cs`
- [x] **T011** `[P0]` `[Backend]` Upgrade `GET /health` in `Program.cs` to actively probe SQL Server (`CanConnectAsync()`) and return `503 Service Unavailable` when DB is unreachable (and stop swallowing fatal DB init errors silently)
- [x] **T012** `[P0]` `[Backend]` `[P]` Fix `UpdateVideoAsync` missing `CategoryId` validation (`400` instead of `500`), fix `UpdateCategoryAsync` duplicate name check, paginate `GET /api/admin/users` eliminating N+1 `GetRolesAsync`, and fix stale `"Brevo"` copy when Gmail SMTP is active
- [x] **T013** `[P0]` `[Backend]` `[P]` Harden `HlsTranscodingService.cs` (recover stuck `HlsStatus = "Processing"` rows on startup, remove unread `RedirectStandardOutput`, call `proc.Kill(entireProcessTree: true)` on timeout)
- [x] **T014** `[P0]` `[Backend]` `[P]` Remove committed `.mp4` test file (`wwwroot/uploads/videos/4ccf090e...mp4`) from git, gate demo account seeding behind `Security:SeedDemoAccounts` config flag, and add `WebApplicationFactory` HTTP **Integration Tests** in `backend/tests/VidPulse.Tests/`

### 1B. Web Frontend — Bug Fixes, RBAC & Parity (`frontend/`)

- [x] **T015** `[P0]` `[Web]` Fix **Navbar responsive dead zone (`768px–1279px`)** in `frontend/src/components/Navbar.tsx` so `Subscriptions`, `History`, and `Playlists` are always reachable across tablet and small-laptop breakpoints
- [x] **T016** `[P0]` `[Web]` Fix comment delete button RBAC in `frontend/src/components/WatchClient.tsx` to display for **Moderator**, **Video Owner** (`video.isChannelOwner`), comment author, and Admin (matching backend)
- [x] **T017** `[P0]` `[Web]` Add **My Videos pagination** (`page` + Prev/Next controls) and render unused `totalVideos` & `totalDislikes` metrics in `frontend/src/app/studio/page.tsx`
- [x] **T018** `[P0]` `[Web]` Add auth & ownership guards to `frontend/src/app/studio/upload/page.tsx` and `frontend/src/app/studio/edit/page.tsx`, plus proper loading/error state for the `existing` video query
- [x] **T019** `[P0]` `[Web]` Add **Email Delivery Test & API Health** tab to `frontend/src/app/admin/page.tsx` wiring `POST /api/admin/email/test` and `GET /health`
- [x] **T020** `[P0]` `[Web]` `[P]` Add `isError` fallback states to `/subscriptions`, `/history`, `/playlists`, `/studio`, and `/admin`, and replace silent deletes & `window.confirm` with a reusable accessible `<ConfirmDialog>`
- [x] **T021** `[P0]` `[Web]` `[P]` Add real fallback thumbnail (`frontend/public/placeholder-thumb.svg`), wrap all `thumbnailUrl` & `hlsManifestUrl` references with `resolveApiUrl()`, and invalidate React Query caches (`["videos"]`, `["video", id]`, `["channel", "me"]`) after create/edit/delete
- [x] **T022** `[P0]` `[Web]` `[P]` Harden `frontend/server.mjs` (fix path-traversal `OUT_DIR + path.sep`, wrap `new URL()` in `try/catch`, add stream `.on("error")` handlers, align fallback behavior with `staticwebapp.config.json`)
- [x] **T023** `[P0]` `[Web]` `[P]` Fix `WatchClient.tsx` bugs (preserve playback time on HLS `Processing → Ready` transition, add `Hls.Events.ERROR` fallback to `/stream`, stop zeroing `durationSeconds` on mount, close Save-to-Playlist modal on `Escape`/backdrop), sync Navbar search with `?search=`, sync `HomeFeedClient` filters/page to URL params, remove hardcoded `port 5000`/`Brevo` copy, and gate demo quick-login behind `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`

### 1C. Mobile & Expo Web — Compatibility, Bug Fixes & Parity (`mobile/`)

- [x] **T024** `[P0]` `[Mobile]` Build cross-platform `ConfirmModal` component and replace all destructive multi-button `Alert.alert` calls (`studio.tsx`, `library.tsx`, `history.tsx`, `admin.tsx`, `watch/[id].tsx`) so deletes work on **Expo Web Demo (GitHub Pages)** as well as Native
- [x] **T025** `[P0]` `[Mobile]` Fix `mobile/src/lib/uploadMedia.ts` to convert URI to a real `Blob`/`File` when `Platform.OS === 'web'` so video/thumbnail uploads work in Expo Web
- [x] **T026** `[P0]` `[Mobile]` Fix Backend Server Switcher (`applyServerUrl` in `mobile/app/(tabs)/library.tsx`) to atomically clear auth tokens (`SecureStore`), Redux auth/notifications slices, RTK Query cache, and MobX `watchQueueStore`
- [x] **T027** `[P0]` `[Mobile]` Wire inline **Category Rename** (`useUpdateCategoryMutation`), add confirmation modal on category delete, and disable self-Admin demotion pill in `mobile/app/admin.tsx`
- [x] **T028** `[P0]` `[Mobile]` Wire `useGetHlsStatusQuery` polling while `Processing` in `mobile/app/watch/[id].tsx`, reset `lastSavedProgressRef` on video navigation, record watch history for YouTube videos on open, and add try/catch error toasts on all optimistic mutations (`history.tsx`, `watch/[id].tsx`)
- [x] **T029** `[P0]` `[Mobile]` `[P]` Refetch `getMe` + add manual token input fallback in `mobile/app/(auth)/verify-email.tsx`, initialize `VideoForm` `sourceMode` from `initialValues?.videoUrl`, add Studio My Videos pagination, remove dead styles & unused `react-native-reanimated`/`react-native-worklets` packages, and add ESLint (`lint` script)

### 1D. CI/CD, APK Signing & Documentation (`.github/workflows/`, `dev.ps1`, `README.md`)

- [x] **T030** `[P0]` `[CI/CD]` Create `.github/workflows/ci-pr.yml` running on `pull_request` for all 3 layers: Backend `dotnet test`, Frontend `npm run lint` + `npm run build` + **Playwright E2E suite**, and Mobile `typecheck` + `lint` + `npm test`
- [x] **T031** `[P0]` `[CI/CD]` Add `paths:` filters to `.github/workflows/deploy-azure.yml` so `mobile/`-only or `README.md`-only commits do not trigger unnecessary Azure Backend/Frontend redeploys
- [x] **T032** `[P0]` `[CI/CD]` Update `.github/workflows/build-android-apk.yml` to sign release APKs with a persistent keystore from GitHub Secrets (`ANDROID_KEYSTORE_BASE64`) and replace global `usesCleartextTraffic="true"` with a scoped `network_security_config.xml`
- [x] **T033** `[P0]` `[CI/CD]` `[P]` Sync test counts, routes (`mobile/app/`), workflow list, and remove unimplemented double-tap claim across `README.md`, `mobile/README.md`, and `mobile/AGENTS.md`; add `-IncludeMobile` switch to `dev.ps1`

---

# PHASE 2 — P1: Public Channel Pages, Branding & User Account Settings
> Spec: [`002-public-channels-and-user-profiles/spec.md`](specs/002-public-channels-and-user-profiles/spec.md) · Plan: [`plan.md`](specs/002-public-channels-and-user-profiles/plan.md)

- [x] **T034** `[P1]` `[Backend]` Create EF Core migration adding `Handle` (unique case-insensitive index + slug backfill), `AvatarUrl`, `BannerUrl` to `Channel`; `AvatarUrl`, `Bio` to `AppUser`; `DeviceInfo`, `IpAddress` to `RefreshToken`
- [x] **T035** `[P1]` `[Backend]` Implement `GET /api/channels/{idOrHandle}` (public channel profile, stats, `isSubscribed`, `isOwner`) and `GET /api/channels/{id}/videos` (paginated + sort) in `ChannelEndpoints.cs`
- [x] **T036** `[P1]` `[Backend]` Implement `GET /api/subscriptions` (paginated list of channels the authenticated user subscribes to) and extend `PUT /api/channels/me` + `VideoCardDto`/`VideoDetailDto` with `channelHandle` & `channelAvatarUrl`
- [x] **T037** `[P1]` `[Backend]` Implement `PUT /api/users/me` (profile/username/bio/avatar update) and `POST /api/auth/change-password` (verifies current password, updates password, revokes other active sessions)
- [x] **T038** `[P1]` `[Backend]` Implement `GET /api/auth/sessions`, `DELETE /api/auth/sessions/{id}`, `DELETE /api/auth/sessions` (sign out all other devices), and `DELETE /api/users/me` (password-confirmed self-service account deletion sharing transactional cleanup)
- [x] **T039** `[P1]` `[Backend]` `[P]` Add xUnit integration tests for `@handle` lookup & uniqueness, subscribed channels list, change-password session revocation, and self-service account deletion
- [x] **T040** `[P1]` `[Web]` `[P]` Update `frontend/src/lib/types.ts` and add `/channel/*` & `/@*` SPA rewrites to `frontend/server.mjs` and `frontend/public/staticwebapp.config.json`
- [x] **T041** `[P1]` `[Web]` Build public Channel page (`frontend/src/app/channel/page.tsx` + `ChannelClient.tsx` with Banner, Avatar, `@handle`, Subscribe, Videos/About tabs) and make channel names/avatars clickable links across `VideoCard`, `WatchClient`, `history`, and `playlists`
- [x] **T042** `[P1]` `[Web]` Add Subscribed Channels directory strip to `/subscriptions` and upgrade `/studio` Channel Settings tab with `@handle`, Avatar upload, and Banner upload previews
- [x] **T043** `[P1]` `[Web]` Build Account & Security Settings page (`frontend/src/app/settings/page.tsx`: Profile, Change Password, Active Sessions, Delete Account) and add Settings link to `Navbar.tsx`
- [x] **T044** `[P1]` `[Mobile]` `[P]` Add Public Channel, Subscriptions list, and Account/Sessions DTOs & RTK Query hooks to `mobile/src/types/api.ts` and `mobile/src/store/api/vidpulseApi.ts`
- [x] **T045** `[P1]` `[Mobile]` Build `mobile/app/channel/[id].tsx`, link channel names/avatars from `VideoCard` & `watch/[id].tsx`, and add Subscribed Channels carousel to `mobile/app/(tabs)/subscriptions.tsx`
- [x] **T046** `[P1]` `[Mobile]` Add `@handle`, Avatar & Banner picker (`expo-image-picker`) to `mobile/app/(tabs)/studio.tsx` and build `mobile/app/settings.tsx` linked from `library.tsx`
- [x] **T047** `[P1]` `[CI/CD]` Add Playwright E2E + Mobile Jest tests for Public Channel navigation, Subscribed Channels, Change Password, and Settings; update `000-platform-baseline/`

---

# PHASE 3 — P1: Threaded Comments, Liked Videos Library & Advanced Discovery
> Spec: [`003-advanced-comments-and-engagement/spec.md`](specs/003-advanced-comments-and-engagement/spec.md) · Plan: [`plan.md`](specs/003-advanced-comments-and-engagement/plan.md)

- [ ] **T048** `[P1]` `[Backend]` Create EF Core migration adding `ParentCommentId`, `UpdatedAtUtc`, `IsPinned`, `IsCreatorHearted` to `Comments`; new `CommentLikes` table; `LikesDislikes.CreatedAtUtc`; and `AppUser.WatchHistoryPaused` with supporting indexes
- [ ] **T049** `[P1]` `[Backend]` Implement paginated `GET /api/videos/{id}/comments?sort=top|newest&page=&pageSize=` and `GET /api/comments/{id}/replies`, and remove unbounded comments list from `GET /api/videos/{id}` (keeping `commentsCount`)
- [ ] **T050** `[P1]` `[Backend]` Implement threaded reply creation (`POST /api/videos/{id}/comments` with `parentCommentId?`), comment edit (`PUT /api/comments/{id}`), comment like toggle (`POST /api/comments/{id}/like`), creator pin (`POST /api/comments/{id}/pin`), creator heart (`POST /api/comments/{id}/heart`), and SSE `Reply`/`CommentHeart` notifications
- [ ] **T051** `[P1]` `[Backend]` Implement `GET /api/videos/liked?page=&pageSize=` (ordered by `CreatedAtUtc DESC`) and paginate `GET /api/history` + `GET /api/notifications`, plus `PATCH /api/history/pause` enforcing `WatchHistoryPaused` in `POST /api/history/{videoId}`
- [ ] **T052** `[P1]` `[Backend]` Implement `GET /api/videos/trending` (recency-weighted engagement), `GET /api/search/suggestions?q=` (videos + channels), and extend `GET /api/videos` with `uploadedAfter`, `durationBucket`, and matching `channels[]` summary
- [ ] **T053** `[P1]` `[Backend]` `[P]` Add xUnit tests covering threaded replies, single-pin invariant, comment edit ownership, comment likes, liked videos ordering, paused watch history, and trending/search filters
- [ ] **T054** `[P1]` `[Web]` `[P]` Update `frontend/src/lib/types.ts` for threaded comments, liked videos, trending, search suggestions, and paused watch history
- [ ] **T055** `[P1]` `[Web]` Extract `<CommentSection>` (`frontend/src/components/CommentSection.tsx`) with Top/Newest sort, nested replies, inline edit + `(edited)` tag, comment likes, creator heart badge, pinned comment banner, and "Load more" pagination
- [ ] **T056** `[P1]` `[Web]` Build Liked Videos page (`frontend/src/app/liked/page.tsx`) + Navbar link, and add Watch History pagination + **Pause Watch History** toggle on `frontend/src/app/history/page.tsx`
- [ ] **T057** `[P1]` `[Web]` Upgrade `Navbar.tsx` search with debounced **Search Autocomplete** + persisted Recent Searches (`localStorage` parity with Mobile), and add **Trending** tab + Upload Date / Duration filters + matching Channels strip in `HomeFeedClient.tsx`
- [ ] **T058** `[P1]` `[Mobile]` `[P]` Add RTK Query endpoints & optimistic patches for comment replies/edit/like/pin/heart, liked videos, trending, search suggestions, and watch-history pause
- [ ] **T059** `[P1]` `[Mobile]` Upgrade `mobile/app/watch/[id].tsx` comments UI with Top/Newest sort, replies, edit, likes, creator heart/pin, and paginated Load More
- [ ] **T060** `[P1]` `[Mobile]` Build `mobile/app/liked.tsx` linked from `library.tsx` and add pagination + **Pause Watch History** toggle to `mobile/app/history.tsx`
- [ ] **T061** `[P1]` `[Mobile]` Add Search Autocomplete dropdown, matching Channels section, **Trending** sort, and Upload Date / Duration filter sheet to `mobile/app/(tabs)/index.tsx`
- [ ] **T062** `[P1]` `[Mobile]` `[P]` Add pagination to `mobile/app/notifications.tsx`
- [ ] **T063** `[P1]` `[CI/CD]` Add Playwright E2E + Mobile Jest tests covering threaded replies, comment edit/pin, Liked Videos, Pause Watch History, and search filters; update `000-platform-baseline/`

---

# PHASE 4 — P1: Video Lifecycle, Rich Metadata & Pro Player (Web & Mobile)
> Spec: [`004-video-lifecycle-and-player-pro/spec.md`](specs/004-video-lifecycle-and-player-pro/spec.md) · Plan: [`plan.md`](specs/004-video-lifecycle-and-player-pro/plan.md)

### 4A. Backend — Privacy, Scheduling, Metadata, Captions & Blob HLS

- [ ] **T064** `[P1]` `[Backend]` Create EF Core migration adding `Visibility` (`Public`/`Unlisted`/`Private`/`Draft`/`Scheduled`), `ScheduledAtUtc`, `NotifiedSubscribersAtUtc`, `DurationSeconds`, `TagsJson`, `ChaptersJson` to `Video`, plus `VideoCaptions` table & indexes
- [ ] **T065** `[P1]` `[Backend]` Implement centralized `VideoVisibilityFilter` enforced across all feed, search, trending, related, channel, watch, `/stream`, and `/hls` endpoints (strict Owner/Admin enforcement for `Private`/`Draft`/`Scheduled`)
- [ ] **T066** `[P1]` `[Backend]` Implement `ScheduledPublishService : BackgroundService` (60s interval) to flip due `Scheduled` videos to `Public` and fire subscriber SSE + email notifications once
- [ ] **T067** `[P1]` `[Backend]` Add `.vtt` caption validation (`WEBVTT` header, <= 2 MB) + `POST/DELETE /api/videos/{id}/captions`, `?tag=` filter on `GET /api/videos`, and FFmpeg auto-thumbnail/ffprobe duration extraction when `ffmpeg` is available
- [ ] **T068** `[P1]` `[Backend]` Upgrade `HlsTranscodingService.cs` to persist HLS manifests/segments to Azure Blob Storage when configured (surviving App Service restarts) and add `POST /api/videos/{id}/hls/retry`
- [ ] **T069** `[P1]` `[Backend]` `[P]` Add xUnit tests verifying `Public`/`Unlisted`/`Private`/`Draft`/`Scheduled` access control, scheduled publisher, `.vtt` validation, and tag filtering

### 4B. Web Pro Player & Modern Upload Studio (`frontend/`)

- [ ] **T070** `[P1]` `[Web]` `[P]` Update `frontend/src/lib/types.ts` and render **Duration badges (`MM:SS`)** + Studio Visibility badges on `VideoCard.tsx` and `/studio`
- [ ] **T071** `[P1]` `[Web]` Build Zustand `useQueueStore.ts` (**Up Next Queue** parity with Mobile) + global persistent floating `<MiniPlayer>` mounted in `frontend/src/app/layout.tsx`
- [ ] **T072** `[P1]` `[Web]` Add **Picture-in-Picture (PiP)** button, **Loop** toggle, and **Autoplay Next** toggle with 5-second cancelable end-of-video countdown in `WatchClient.tsx`
- [ ] **T073** `[P1]` `[Web]` Add **Keyboard Shortcuts** (`Space`/`K` play/pause, `J`/`L` `±10s`, `ArrowLeft`/`ArrowRight` `±5s`, `M` mute, `F` fullscreen, `T` theater, `C` captions — safely ignoring inputs) to `WatchClient.tsx`
- [ ] **T074** `[P1]` `[Web]` Add **Share at current timestamp (`?t=`)** modal + `?t=` initial seek, `<track kind="subtitles">` WebVTT **Captions** selector, and clickable description **Chapters / Timestamps** parser in `WatchClient.tsx`
- [ ] **T075** `[P1]` `[Web]` Upgrade `frontend/src/components/VideoForm.tsx` with **Drag-and-Drop Upload**, visual progress bar, **Cancel/Abort (`xhr.abort()`)**, client-side video duration probe + optional `<canvas>` auto-thumbnail capture, Visibility/Schedule picker, Tags input, and Captions manager

### 4C. Mobile Native Pro Player (`mobile/`)

- [ ] **T076** `[P1]` `[Mobile]` Configure `expo-video` plugin in `mobile/app.json` with `{ "supportsBackgroundPlayback": true, "supportsPictureInPicture": true }` and install `expo-screen-orientation`
- [ ] **T077** `[P1]` `[Mobile]` Upgrade `mobile/src/components/PlayerContext.tsx` to enable `staysActiveInBackground`, `showNowPlayingNotification` (lock-screen controls), and `playToEnd` listener triggering **Autoplay Next** (`watchQueueStore.playNext()` or top related video)
- [ ] **T078** `[P1]` `[Mobile]` Implement **Fullscreen Landscape orientation** toggle, **Double-tap `±10s` seek** overlays, and **Swipe-down to minimize** gesture (`react-native-gesture-handler`) in `mobile/app/watch/[id].tsx`
- [ ] **T079** `[P1]` `[Mobile]` Persist MobX `WatchQueueStore` to `AsyncStorage` and wire unused `setCurrentVideo()` & `playPrevious()` in `QueueModal.tsx` and `watch/[id].tsx`
- [ ] **T080** `[P1]` `[Mobile]` `[P]` Add **Duration badges** to `mobile/src/components/VideoCard.tsx`, clickable Chapters/Timestamps + Captions toggle + Share at `?t=` in `watch/[id].tsx`
- [ ] **T081** `[P1]` `[Mobile]` Add Visibility (`Public`/`Unlisted`/`Private`/`Draft`/`Scheduled`), Schedule picker, Tags, Captions, and thumbnail upload progress bar to `mobile/src/components/VideoForm.tsx`
- [ ] **T082** `[P1]` `[CI/CD]` Add Playwright E2E + Mobile Jest tests for video visibility privacy, keyboard shortcuts, Web Mini-Player/Queue, `?t=` seek, and Mobile queue persistence; update `000-platform-baseline/`

---

# PHASE 5 — P2: Playlists Pro, Content Reporting & Trust/Safety Moderation
> Spec: [`005-playlists-pro-and-moderation/spec.md`](specs/005-playlists-pro-and-moderation/spec.md) · Plan: [`plan.md`](specs/005-playlists-pro-and-moderation/plan.md)

- [ ] **T083** `[P2]` `[Backend]` Create EF Core migration adding `Description` & `Visibility` (`Private`/`Unlisted`/`Public`) to `Playlists`; `Position` to `PlaylistVideos`; new `ContentReports` & `AuditLogs` tables; and `IsBanned`/`BannedUntilUtc`/`BannedReason` to `AppUser`
- [ ] **T084** `[P2]` `[Backend]` Implement `PUT /api/playlists/{id}`, `PUT /api/playlists/{id}/reorder` (atomic `Position` update), public/unlisted access in `GET /api/playlists/{id}`, and public playlists tab on `GET /api/channels/{id}`
- [ ] **T085** `[P2]` `[Backend]` Create new Vertical Slice `Features/Moderation/ModerationEndpoints.cs` (`POST /api/reports` with dedup + rate limit, `GET /api/moderation/reports`, `PATCH /api/moderation/reports/{id}` for dismiss / remove content / suspend user)
- [ ] **T086** `[P2]` `[Backend]` Implement `AuditLogService` and add `POST /api/admin/users/{id}/ban`, `POST /api/admin/users/{id}/unban` (enforcing ban on login/refresh/auth guard & preventing Moderators from banning Admins/Mods), `GET /api/admin/overview` (platform-wide stats), and `GET /api/admin/audit-logs`
- [ ] **T087** `[P2]` `[Backend]` `[P]` Add xUnit tests for playlist reorder & visibility, report deduplication, Moderator vs Admin hierarchy, banned-user `403` rejection, and immutable audit log writes
- [ ] **T088** `[P2]` `[Web]` `[P]` Update `frontend/src/lib/types.ts` and add `/playlist/*` SPA rewrite in `frontend/server.mjs` and `staticwebapp.config.json`
- [ ] **T089** `[P2]` `[Web]` Upgrade `frontend/src/app/playlists/page.tsx` (edit title/description/visibility, drag-and-drop video reorder, render `thumbnailUrl`, copy share link, **Play All** loading `useQueueStore` + `/watch?id=&list=`) and add shareable public `/playlist` page
- [ ] **T090** `[P2]` `[Web]` Add `<ReportModal>` on videos, comments, and channels (`WatchClient`, `CommentSection`, `ChannelClient`)
- [ ] **T091** `[P2]` `[Web]` Build dedicated **Moderator Console** (`frontend/src/app/moderation/page.tsx`, accessible to `Moderator` & `Admin` with Navbar link) for reviewing reports, dismissing, removing content, or suspending users
- [ ] **T092** `[P2]` `[Web]` Upgrade `frontend/src/app/admin/page.tsx` with **Platform Overview** KPI tab, **Audit Logs** tab, and **Ban / Unban User** actions
- [ ] **T093** `[P2]` `[Mobile]` `[P]` Add RTK Query hooks for playlist edit/reorder, reporting, moderation queue, ban/unban, platform overview, and audit logs
- [ ] **T094** `[P2]` `[Mobile]` Upgrade `mobile/app/playlist/[id].tsx` with edit metadata, visibility toggle, move up/down reorder, share link, and **Play All** into MobX `watchQueueStore`
- [ ] **T095** `[P2]` `[Mobile]` Add `ReportModal` on `watch/[id].tsx` & `channel/[id].tsx` and build `mobile/app/moderation.tsx` (visible in `library.tsx` for `Moderator` & `Admin`)
- [ ] **T096** `[P2]` `[Mobile]` Add **Overview**, **Audit Logs**, and **Ban/Unban** controls to `mobile/app/admin.tsx`
- [ ] **T097** `[P2]` `[CI/CD]` Add Playwright E2E + Mobile Jest tests for Play All playlist, Moderator report triage, and banned-user `403` enforcement; update `000-platform-baseline/`

---

# PHASE 6 — P2: Time-Series Analytics, Native Push, Offline, Web Theme & WCAG 2.1 AA
> Spec: [`006-analytics-notifications-and-native/spec.md`](specs/006-analytics-notifications-and-native/spec.md) · Plan: [`plan.md`](specs/006-analytics-notifications-and-native/plan.md)

### 6A. Backend — Time-Series Analytics, Retention, Preferences & Push

- [ ] **T098** `[P2]` `[Backend]` Create EF Core migration adding `VideoDailyStats (VideoId, DateUtc, ViewsCount)`, `Subscriptions.CreatedAtUtc`, `NotificationPreferences`, and `DevicePushTokens`
- [ ] **T099** `[P2]` `[Backend]` Add bounded `IMemoryCache` **30-min view deduplication** (preventing F5 refresh spam) + atomic `VideoDailyStats` daily upsert in `VideoEndpoints.cs`
- [ ] **T100** `[P2]` `[Backend]` Implement `GET /api/channels/me/analytics/timeseries?range=7d|28d|90d` returning daily views, new subscribers, new likes, **average watch time**, and **audience retention %** aggregated from `WatchHistories`
- [ ] **T101** `[P2]` `[Backend]` Implement `GET/PUT /api/notifications/preferences` (per-type Email & Push opt-in/opt-out), `DELETE /api/notifications/{id}`, `POST/DELETE /api/notifications/devices`, and `BackgroundPushService` dispatching to Expo Push API (`FCM` / `APNs`) respecting preferences
- [ ] **T102** `[P2]` `[Backend]` `[P]` Add xUnit tests for view deduplication, daily time-series & retention math, notification preference enforcement, and Expo Push HTTP dispatch

### 6B. Web — Analytics Charts, Theme Switcher, Cold-Start, SEO & WCAG 2.1 AA (`frontend/`)

- [ ] **T103** `[P2]` `[Web]` Upgrade `/studio` Analytics tab with interactive **7d / 28d / 90d Charts** (Views, Subscribers, Likes) and per-video **Average Watch Time & Retention %** breakdown
- [ ] **T104** `[P2]` `[Web]` Add Notification delete button in `Navbar.tsx` dropdown and **Notification Preferences** tab in `/settings`
- [ ] **T105** `[P2]` `[Web]` `[P]` Implement **Light / Dark / System Theme Switcher** (`useUiStore` + `Navbar` toggle + clean `globals.css` theme tokens, matching Mobile parity)
- [ ] **T106** `[P2]` `[Web]` `[P]` Implement Azure **Cold-Start Banner** (shown when `apiFetch` exceeds `3.5s`, matching Mobile parity)
- [ ] **T107** `[P2]` `[Web]` `[P]` Add dynamic `document.title` updates on `/watch`, `/channel`, `/playlist`, complete OpenGraph/Twitter/icon metadata in `layout.tsx`, and serve `public/.well-known/assetlinks.json` & `apple-app-site-association` for Mobile Deep Links
- [ ] **T108** `[P2]` `[Web]` Complete full **WCAG 2.1 AA Accessibility Pass**: associate all `<label htmlFor>`/`id` pairs, add `aria-label` to every icon-only button, add `role="tablist"`/`role="tab"`/`aria-selected` on Studio & Admin tabs, `aria-expanded`/`aria-haspopup` on dropdowns, `aria-pressed` on toggle buttons, `aria-live="polite"` on `ToastContainer`, and skip-to-main-content link

### 6C. Mobile — Native Push, Universal/App Links, Offline Downloads & Charts (`mobile/`)

- [ ] **T109** `[P2]` `[Mobile]` Configure **Universal Links** (`ios.associatedDomains`) & **Android App Links** (`android.intentFilters`) in `mobile/app.json` for `https://vidpulse-web-ahmed.azurewebsites.net/*`
- [ ] **T110** `[P2]` `[Mobile]` Integrate `expo-notifications` (`src/lib/pushNotifications.ts` with `Platform.OS !== 'web'` guard) to register Expo Push Tokens on login, unregister on logout, and deep-link on push notification tap
- [ ] **T111** `[P2]` `[Mobile]` Add **Notification Preferences** UI in `mobile/app/settings.tsx` and notification delete action in `mobile/app/notifications.tsx`
- [ ] **T112** `[P2]` `[Mobile]` Build **Offline Video Downloads** (`expo-file-system`, `downloadsSlice.ts`, download progress on non-YouTube videos in `watch/[id].tsx`, and `mobile/app/downloads.tsx` linked from `library.tsx` with offline `expo-video` playback & storage clear)
- [ ] **T113** `[P2]` `[Mobile]` `[P]` Add **Offline Network Banner** (`expo-network`), **System Theme auto-sync** (`useColorScheme()` with `system`/`dark`/`light`), and **Haptic feedback** (`expo-haptics` on like, subscribe, queue actions)
- [ ] **T114** `[P2]` `[Mobile]` Add **7d / 28d / 90d Analytics Charts** & Audience Retention rows to `mobile/app/(tabs)/studio.tsx`

### 6D. Final Verification

- [ ] **T115** `[P2]` `[CI/CD]` Add `@axe-core/playwright` WCAG 2.1 AA accessibility assertions to `frontend/e2e/vidpulse.spec.ts` plus E2E tests for Theme toggle, Notification preferences, and Analytics charts
- [ ] **T116** `[P2]` `[CI/CD]` Run complete cross-platform verification (`dotnet test`, `frontend` lint/build/Playwright, `mobile` typecheck/lint/Jest) and update `.specify/specs/000-platform-baseline/`

---

# PHASE 7 — P1: Multi-Tenant Private Workspaces & Learning SaaS
> Spec: [`007-private-workspaces-and-learning-saas/spec.md`](specs/007-private-workspaces-and-learning-saas/spec.md) · Plan: [`plan.md`](specs/007-private-workspaces-and-learning-saas/plan.md)

- [x] **T117** `[P1]` `[Backend]` Add `Workspace`, `WorkspaceMember`, `WorkspaceInvite` entities and extend `Video`, `Playlist`, `PlaylistVideo`, `WatchHistory` in `Entities.cs` and `AppDbContext.cs`
- [x] **T118** `[P1]` `[Backend]` Generate `Phase7PrivateWorkspacesSaaS` EF Core migration, update `DatabaseInitializer.EnsureSchemaAsync` + demo workspace seed, and update `UserDeletionHelper.cs`
- [x] **T119** `[P1]` `[Backend]` Implement private container (`PublicAccessType.None`) + `private://videos/` local storage + Azure User Delegation SAS helper in `MediaStorageService.cs`
- [x] **T120** `[P1]` `[Backend]` Implement `PlaybackTokenService.cs` (HMAC-SHA256) and `WorkspaceAccessHelper.cs` (tenant isolation & `404` anti-enumeration)
- [x] **T121** `[P1]` `[Backend]` Enforce `Visibility == "Public"` filtering, `POST /api/videos/{id}/playback-grant`, signed `/stream` & `/hls`, and atomic workspace quota reservation across `VideoEndpoints`, `ChannelEndpoints`, `InteractionEndpoints`, `HistoryEndpoints`, and `PlaylistEndpoints`
- [x] **T122** `[P1]` `[Backend]` Implement `Features/Workspaces/WorkspaceEndpoints.cs` (workspace CRUD, member management, SHA-256 atomic invites + email, ordered courses, progress report, formula-safe CSV export) and upgrade `HistoryEndpoints.cs` completion tracking (`>= 90%`)
- [x] **T123** `[P1]` `[Backend]` Add comprehensive xUnit + `WebApplicationFactory` integration tests in `backend/tests/VidPulse.Tests/WorkspaceSaaSTests.cs`
- [x] **T124** `[P1]` `[Web]` Update `frontend/src/lib/types.ts`, `frontend/src/lib/api.ts`, `frontend/server.mjs`, `staticwebapp.config.json`, and `Navbar.tsx`
- [x] **T125** `[P1]` `[Web]` Build `/workspaces` and `/workspace` (`WorkspaceClient.tsx` with Lessons, Courses & Progress + CSV export, Members & Invites, and Settings tabs)
- [x] **T126** `[P1]` `[Web]` Build `/invite` (`invite/page.tsx`) with login-redirect preservation and atomic invite acceptance
- [x] **T127** `[P1]` `[Web]` Upgrade `VideoForm.tsx` and `WatchClient.tsx` (signed playback grant + dynamic watermark + completion badge)
- [x] **T128** `[P1]` `[CI/CD]` Add Playwright E2E Test 10 in `frontend/e2e/vidpulse.spec.ts`
- [x] **T129** `[P1]` `[CI/CD]` Verify full-stack local E2E run (`dotnet test`, `frontend` build + `npx playwright test`, `mobile` typecheck + `npm test`)
- [x] **T130** `[P1]` `[CI/CD]` Sync `.specify/README.md`, `.specify/tasks.md`, `.specify/specs/000-platform-baseline/`, and root `README.md`

---

# PHASE 8 — P1: Commercial SaaS Billing, Plan/Seat Gating, Audit Logs, Tenant Governance & Branding
> Spec: [`008-saas-billing-governance-and-branding/spec.md`](specs/008-saas-billing-governance-and-branding/spec.md) · Plan: [`plan.md`](specs/008-saas-billing-governance-and-branding/plan.md)

- [x] **T131** `[P1]` `[Backend]` Extend `Workspace` & `Video` and add `ProcessedWebhookEvent`, `WorkspaceAuditLog`, `CourseCertificate` in `Entities.cs` and `AppDbContext.cs`
- [x] **T132** `[P1]` `[Backend]` Generate `Phase8SaasBillingGovernance` EF migration, update `DatabaseInitializer.EnsureSchemaAsync`, `UserDeletionHelper.cs`, and `WorkspaceEndpoints.DeleteWorkspaceAsync`
- [x] **T133** `[P1]` `[Backend]` Create `WorkspacePlanCatalog.cs`, `WorkspaceAuditLogger.cs`, and `MediaStorageService.TryCreateBlobWriteSasUrlAsync`
- [x] **T134** `[P1]` `[Backend]` Implement `Features/Billing/BillingEndpoints.cs` (`/api/billing/plans`, `/api/workspaces/{id}/billing/checkout`, `/api/webhooks/billing` with HMAC-SHA256 & idempotency)
- [x] **T135** `[P1]` `[Backend]` Enforce Plan Lock, `MaxSeats` (`402`), Feature Gating (`402`), Tenant Suspension (`403`), Scheduled Lessons (`PublishAtUtc`), Embed CSP, Audit Logs, Direct Upload SAS, and Course Certificates across `WorkspaceAccessHelper`, `VideoEndpoints`, and `WorkspaceEndpoints`
- [x] **T136** `[P1]` `[Backend]` Add Platform Admin Tenant Governance endpoints (`/api/admin/tenants`, `/suspend`, `/unsuspend`, `/plan`) in `AdminEndpoints.cs`
- [x] **T137** `[P1]` `[Backend]` Add comprehensive integration tests in `WorkspaceSaaSTests.cs`
- [x] **T138** `[P1]` `[Web]` Update `types.ts`, `api.ts`, `server.mjs`, `staticwebapp.config.json`, and create `/certificate` verification page
- [x] **T139** `[P1]` `[Web]` Upgrade `WorkspaceClient.tsx` with Billing & Plan tab, Audit Logs tab, Branding & Embed Settings, Suspended banner, and Claim Certificate button
- [x] **T140** `[P1]` `[Web]` Upgrade `VideoForm.tsx` with Scheduled Release (`PublishAtUtc`) picker
- [x] **T141** `[P1]` `[Web]` Upgrade `admin/page.tsx` with `SaaS Tenants` governance & MRR dashboard tab
- [x] **T142** `[P1]` `[CI/CD]` Update Test 10 & add Playwright E2E Test 11 in `frontend/e2e/vidpulse.spec.ts`
- [x] **T143** `[P1]` `[CI/CD]` Run full-stack verification (`dotnet test`, `frontend` build + `npx playwright test`, `mobile` typecheck + `npm test`)
- [x] **T144** `[P1]` `[CI/CD]` Overhaul `README.md` and sync `.specify/` docs
