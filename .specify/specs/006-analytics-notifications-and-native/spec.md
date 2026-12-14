# Feature Specification: Time-Series Analytics, Native Push, Offline, Web Theme & Accessibility

- **Spec ID**: `006-analytics-notifications-and-native`
- **Priority**: `P2`
- **Status**: `Planned`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN)`

---

## 1. Problem Statement & Business Value

To elevate VidPulse from a strong full-stack app to a complete cross-platform product, five high-impact quality-of-life and native pillars remain missing:
1. **Creator Analytics** only shows flat all-time totals (no daily trends, no watch-time / audience retention metrics despite `WatchHistories` storing progress/duration).
2. **Notifications** only work while the app is open via foreground SSE, have no per-type opt-out preferences, no individual notification deletion, and no native mobile Push Notifications (FCM / APNs).
3. **Mobile Native Ergonomics** lacks **Universal Links / Android App Links** (so email verification, password reset, and shared video links open directly in the app), **Offline Video Downloads**, **Network Offline Banner**, system theme auto-sync, and haptic feedback.
4. **Web Visual Polish & Parity** lacks a **Dark / Light Theme Toggle** (already present on Mobile) and Azure **Cold-Start Banner** (already present on Mobile).
5. **SEO & WCAG 2.1 AA Accessibility** lacks dynamic `document.title` / OpenGraph metadata, associated `<label htmlFor>`, `aria-label` on icon buttons, ARIA tab/dialog/pressed semantics, `aria-live` toast announcements, and a skip-to-content link.

---

## 2. User Stories & Acceptance Criteria

### US1 — Time-Series Creator Analytics & Audience Retention
**As a** creator,
**I want** interactive 7-day / 28-day / 90-day charts for views, subscribers, likes, average watch time, and audience retention % in Creator Studio,
**So that** I can track channel growth and see how long viewers stay engaged.

**Acceptance Criteria**:
- **Given** `GET /api/channels/me/analytics/timeseries?range=7d|28d|90d`, **Then** daily aggregated series (`date`, `views`, `newSubscribers`, `newLikes`, `avgWatchSeconds`, `avgRetentionPercent`) return cleanly using `VideoDailyStats` + `Subscriptions.CreatedAtUtc` + `LikesDislikes.CreatedAtUtc` + `WatchHistories`.
- **Given** `/studio` Analytics tab on Web & Mobile, **Then** responsive SVG/chart visualizations render views trend, subscriber growth, and per-video retention % alongside KPI cards.

### US2 — Notification Preferences, Deletion & Native Push (FCM / APNs)
**As a** user,
**I want to** delete notifications, choose which notification types send me in-app/email/push alerts, and receive native push notifications on Android/iOS even when the app is closed,
**So that** I never miss important alerts and never get spammed.

**Acceptance Criteria**:
- **Given** `/settings` → Notifications (Web & Mobile), **When** toggling `NewVideo`, `Comment`, `Reply`, `Like`, `Subscribe` for Email & Push channels (`PUT /api/notifications/preferences`), **Then** backend skips disabled channels before queueing emails or pushes.
- **Given** any notification item, **When** clicking Delete (`DELETE /api/notifications/{id}`), **Then** it is removed from DB and UI immediately.
- **Given** a signed-in Mobile device granting push permission, **When** registering its Expo Push Token via `POST /api/notifications/devices`, **Then** new notifications dispatch via Expo Push Service (`https://exp.host/--/api/v2/push/send`) asynchronously alongside SSE.

### US3 — Mobile Universal/App Links, Offline Downloads & Network Resilience
**As a** Mobile user,
**I want** VidPulse links to open directly in the native app, an offline banner when connectivity drops, and the ability to download non-YouTube videos for offline playback,
**So that** VidPulse behaves like a true mobile-first video app.

**Acceptance Criteria**:
- **Given** a user tapping a `https://vidpulse-web-ahmed.azurewebsites.net/watch/1` or `/verify-email?...` link on Android/iOS, **Then** App Links / Universal Links open the matching Expo Router screen directly.
- **Given** a non-YouTube video on Mobile, **When** tapping **Download**, **Then** `expo-file-system` downloads the stream with progress indicator into app storage and lists it in **Library → Downloads** for offline playback via `expo-video`.
- **Given** loss of internet connectivity, **Then** an offline banner appears via `expo-network` while downloaded videos remain playable.

### US4 — Web Theme Switcher, Cold-Start Indicator, SEO & WCAG 2.1 AA Accessibility
**As a** Web user (including keyboard and screen-reader users),
**I want** Light/Dark/System theme switching, a cold-start banner on slow Azure wakes, accurate page titles/OpenGraph metadata, and full WCAG 2.1 AA keyboard/ARIA accessibility,
**So that** the Web app is welcoming, polished, and accessible to everyone.

**Acceptance Criteria**:
- **Given** Web Navbar, **When** toggling Light / Dark / System theme, **Then** preference persists in `localStorage` and applies consistently without conflicting `globals.css` body rules.
- **Given** Web requests exceeding `3.5s`, **Then** a subtle Azure Cold-Start banner informs the user (matching Mobile's `ColdStartBanner`).
- **Given** `/watch?id=...` or `/channel?id=...`, **Then** `document.title` updates dynamically to `<Video Title> — VidPulse` / `<Channel Name> — VidPulse`.
- **Given** an automated accessibility audit (`@axe-core/playwright`) on `/`, `/watch`, `/login`, `/studio`, `/playlists`, `/admin`, **Then** zero critical or serious WCAG 2.1 AA violations are reported.

---

## 3. Functional Requirements

- **FR-001**: Add `VideoDailyStats (VideoId, DateUtc, ViewsCount)` table incremented atomically on deduplicated views (IP/user 30-min sliding window in `IMemoryCache` to stop refresh spam) and `Subscriptions.CreatedAtUtc`.
- **FR-002**: Add `NotificationPreferences` columns/table, `DevicePushTokens (Id, UserId, PushToken, Platform, UpdatedAtUtc)` table, `BackgroundPushService` posting to Expo Push API over HTTPS (zero paid broker needed), and `DELETE /api/notifications/{id}`.
- **FR-003**: Serve `/.well-known/assetlinks.json` (Android) and `/.well-known/apple-app-site-association` (iOS) from `frontend/public/.well-known/` + `frontend/server.mjs` and configure `associatedDomains` / `intentFilters` in `mobile/app.json`.
- **FR-004**: Add `expo-file-system`, `expo-network`, `expo-notifications`, `expo-haptics` on Mobile with graceful `Platform.OS === 'web'` guards; sync `uiSlice.theme` with `useColorScheme()` (`system` | `dark` | `light`).
- **FR-005**: Fix all Web a11y gaps (`htmlFor`/`id`, icon button `aria-label`, `role="tablist"`/`tab`/`aria-selected`, `aria-expanded`/`aria-haspopup`, `aria-pressed`, `aria-live="polite"`, skip-to-content link) and add OpenGraph/Twitter metadata + dynamic `document.title`.

## 4. Non-Functional Requirements

- **NFR-001**: View deduplication (`IMemoryCache` bounded size limit) MUST prevent single-user F5 spam without requiring Redis (`$0/mo` compliant).
- **NFR-002**: Offline downloads MUST NOT allow downloading `Private` videos owned by others or YouTube-embedded streams, and MUST cap local storage with a clear-downloads option.

## 5. Out of Scope

- Paid Redis/SignalR backplane, multi-region CDN, Chromecast/AirPlay SDKs.
