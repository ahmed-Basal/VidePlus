# Technical Implementation Plan: Time-Series Analytics, Native Push, Offline, Web Theme & Accessibility

- **Spec Reference**: `./spec.md`
- **Status**: `Draft`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Uses Expo Push HTTP API (free), SQL daily rollup table, and bounded `IMemoryCache`. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | Extends `Channels`, `Notifications`, `Videos` slices; atomic `VideoDailyStats` upsert. |
| Art. III — Security, Auth & Rate Limits | PASS | Token ownership verified on device unregister & notification delete; view spam dedup. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Adds `.well-known/*` static files, theme toggle, Cold-Start banner, and `@axe-core/playwright`. |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | All native modules (`expo-notifications`, `expo-file-system`, `expo-haptics`) wrapped with `Platform.OS !== 'web'` guards. |
| Art. VI — Cross-Platform Parity | PASS | Web gains Theme Toggle & Cold-Start Banner; Mobile gains System Theme & Retention charts. |
| Art. VII — Testing & CI/CD Gates | PASS | Adds axe-core a11y gate in Playwright + xUnit analytics/push tests + Mobile Jest tests. |

---

## 2. Architecture & Component Design

### Data Model & Schema Changes
- `VideoDailyStats` (New): composite PK `(VideoId, DateUtc)` (`date`), `ViewsCount` (`int`), FK → `videos.Id` (`Cascade`).
- `Subscriptions`: add `CreatedAtUtc` (`datetime2`, default `SYSUTCDATETIME()`), index `(ChannalId, CreatedAtUtc)`.
- `NotificationPreferences` (New): PK `AppUserId`, bool columns (`EmailNewVideo`, `EmailComment`, `EmailReply`, `PushNewVideo`, `PushComment`, `PushReply`, `PushLike`, `PushSubscribe`).
- `DevicePushTokens` (New): `Id`, `AppUserId`, `PushToken` (`nvarchar(200)`, unique), `Platform` (`android`|`ios`), `UpdatedAtUtc`.

### API Contracts
| Method | Route | Auth | Summary |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/channels/me/analytics/timeseries` | Auth | `?range=7d\|28d\|90d` → daily `views`, `newSubscribers`, `newLikes`, plus `avgWatchSeconds` & `avgRetentionPercent` per video |
| `GET/PUT` | `/api/notifications/preferences` | Auth | Read/update per-channel notification opt-ins |
| `DELETE` | `/api/notifications/{id}` | Auth (Recipient) | Deletes single notification |
| `POST/DELETE` | `/api/notifications/devices` | Auth | Registers/unregisters Expo Push Token for current user |

### Web & Mobile Implementation
- **Web**:
  - Lightweight chart components (or `recharts`) in `/studio` Analytics tab with 7d/28d/90d selector.
  - Theme switcher (`light` / `dark` / `system`) in `useUiStore` + `Navbar` + fixed `globals.css` CSS variables; `ColdStartBanner` triggered by >3.5s in-flight `apiFetch` timer.
  - Accessibility sweep across all 14+ pages + `@axe-core/playwright` check in `frontend/e2e/vidpulse.spec.ts`.
  - Dynamic `document.title` hook + OpenGraph/Twitter metadata in `layout.tsx` + `public/.well-known/assetlinks.json` & `apple-app-site-association`.
- **Mobile**:
  - `src/lib/pushNotifications.ts` (`expo-notifications` registration & tap deep-linking).
  - `src/store/slices/downloadsSlice.ts` + `src/lib/offlineDownloads.ts` (`expo-file-system` download manager + `app/downloads.tsx` linked from `library.tsx`).
  - `src/components/OfflineBanner.tsx` (`expo-network`), `useColorScheme()` system theme mode, `expo-haptics` on like/subscribe/queue actions, and SVG sparkline/bar charts in `studio.tsx` Analytics tab.
