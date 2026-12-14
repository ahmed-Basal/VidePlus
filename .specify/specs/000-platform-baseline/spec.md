# Feature Specification: VidPulse Platform Baseline (As-Is)

- **Spec ID**: `000-platform-baseline`
- **Priority**: `Baseline`
- **Status**: `Implemented`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN) | CI/CD`

---

## 1. Product Overview

**VidPulse (VidePlus)** is a full-stack, cross-platform video streaming and creator studio platform modeled after YouTube and architected to operate at **$0/month** on Microsoft Azure Free Tier + GitHub Pages/Releases.

### Deployed Surfaces
1. **Backend API (`backend/src/VidPulse.Api`)**: `.NET 10` Minimal API organized into 8 Feature-First Vertical Slices (52 HTTP/SSE endpoints).
2. **Web App (`frontend/`)**: `Next.js 15` static export (`output: "export"`) served via zero-dependency Node 22 server (`frontend/server.mjs`), 14 pages, `React Query + Zustand + hls.js`.
3. **Mobile App (`mobile/`)**: `React Native + Expo SDK 58` (Expo Router, 16 screens), `Redux Toolkit + RTK Query + Redux Persist + SecureStore + MobX` (`WatchQueueStore`), deployed to GitHub Pages (Expo Web demo) and GitHub Releases (Android APK).

---

## 2. Implemented Capabilities by Domain

### 2.1 Identity, Hybrid Auth & RBAC
- Registration (`POST /api/auth/register`) auto-provisions a `Channel` and triggers a soft email verification link.
- Login (`POST /api/auth/login`) accepts username or email and returns HMAC-SHA512 JWT access tokens + rotating SHA-256-hashed refresh tokens transported via both `HttpOnly; Secure; SameSite=None` cookies and `Authorization: Bearer` headers.
- Single-flight `401` refresh rotation on Web (`frontend/src/lib/api.ts`) and Mobile (`mobile/src/store/api/baseQuery.ts`).
- Forgot Password, Reset Password (revoking active refresh tokens), Verify Email, and Resend Verification flows.
- Three roles (`Admin`, `Moderator`, `User`) with role-gated Admin Console (`/admin`) and comment moderation permissions on backend.

### 2.2 Video Discovery, Upload & Adaptive Streaming
- Home feed (`GET /api/videos`) with keyword search, category pills, sort (`newest` / `views`), and numbered pagination (Web) / infinite scroll (Mobile).
- Watch page (`/watch/:id`, `/watch?id=`) supporting:
  - Embedded YouTube URLs (`iframe` on Web / `WebView` on Mobile).
  - Self-hosted videos via adaptive FFmpeg HLS (`360p`/`720p` `master.m3u8` + `.ts` via `hls.js` on Web / `expo-video` on Mobile) when `ffmpeg` is available, with automatic `Direct` HTTP 206 Byte-Range streaming fallback on Azure F1 Free.
  - Magic-byte validated uploads (max 100 MB video / 5 MB image) with SHA-256 deduplication to Azure Blob Storage → Cloudinary → local `wwwroot/uploads`.
- Playback speed selector, HLS quality picker (Web), Theater Mode (Web), Persistent Mini-Player (Mobile), and MobX Up Next Watch Queue (Mobile).

### 2.3 Engagement, Subscriptions, History & Playlists
- Likes & Dislikes toggle (`POST /api/videos/{id}/like`) with optimistic updates on Mobile.
- Flat comments (`POST /api/videos/{id}/comments`, `DELETE /api/comments/{id}`).
- Channel subscriptions (`POST /api/channels/{id}/subscribe`) + dedicated Subscriptions feed (`/subscriptions`).
- DB-persisted Watch History (`/history`) with playback resume position (`ProgressSeconds`, `DurationSeconds`), single-item removal, and Clear All.
- Auto-provisioned **Watch Later** playlist + custom user playlists CRUD (`/playlists`, `/playlist/:id`).

### 2.4 Real-Time Notifications & Transactional Email
- Single-use 30-second opaque SSE tickets (`POST /api/notifications/ticket`) → `GET /api/notifications/stream?ticket=...` with 20-second keepalives and bounded per-user channels.
- Pushes `NewVideo`, `Comment`, `Like`, and `Subscribe` notifications in real time to Web (`EventSource`) and Mobile (`react-native-sse` / `EventSource`).
- Transactional & background alert emails via Gmail SMTP → Brevo REST API v3 → DryRun fallback using bounded `Channel<QueuedNotificationEmail>`.

### 2.5 Creator Studio & Admin Console
- Creator Studio (`/studio`, `/(tabs)/studio`): Manage own videos (search, sort, upload, edit, delete), SQL-aggregated Analytics (total views, subscribers, likes, comments, top 5 videos, views by category), and Channel Name/About editor.
- Admin Console (`/admin`): Search users, toggle `User`/`Moderator`/`Admin` roles, delete non-self users, Categories CRUD, and Email delivery test endpoint (`POST /api/admin/email/test`, currently wired on Mobile only).

---

## 3. Existing Verification Coverage

| Layer | Runner | Current Suite | Notes |
| :--- | :--- | :--- | :--- |
| Backend | `xUnit` | **15 test cases** (4 files) | Unit & InMemory tests; zero HTTP integration (`WebApplicationFactory`) tests. |
| Web | `Playwright` | **8 E2E tests** (`vidpulse.spec.ts`) | Covers auth, SSE, subscriptions, history, playlists, upload/stream, rate limit/security, mobile 375px layout, 4-role RBAC; **not wired into GitHub Actions**. |
| Mobile | `Jest (ts-jest)` | **12 unit + 1 live integration** (5 files) | Covers `baseQuery`, formatters, Redux slices, MobX queue; live integration skipped unless `LIVE_API_URL` is set. |

---

## 4. Known Gaps Summary (Tracked in Specs `001`–`006`)

All observed bugs, security/concurrency gaps, Web↔Mobile parity gaps, and missing YouTube-class product features are specified in detail across:
- [`001-stability-security-and-parity`](../001-stability-security-and-parity/spec.md)
- [`002-public-channels-and-user-profiles`](../002-public-channels-and-user-profiles/spec.md)
- [`003-advanced-comments-and-engagement`](../003-advanced-comments-and-engagement/spec.md)
- [`004-video-lifecycle-and-player-pro`](../004-video-lifecycle-and-player-pro/spec.md)
- [`005-playlists-pro-and-moderation`](../005-playlists-pro-and-moderation/spec.md)
- [`006-analytics-notifications-and-native`](../006-analytics-notifications-and-native/spec.md)
