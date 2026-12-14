# Implementation Tasks: Time-Series Analytics, Native Push, Offline, Web Theme & Accessibility

- **Spec**: `./spec.md` · **Plan**: `./plan.md`

---

## Phase 1 — Backend Analytics, Push & Preferences

- [ ] **T001** [US1, US2] Create EF Core migration adding `VideoDailyStats`, `Subscriptions.CreatedAtUtc`, `NotificationPreferences`, and `DevicePushTokens`
- [ ] **T002** [US1] Add bounded `IMemoryCache` view deduplication (30-min window) + atomic `VideoDailyStats` upsert in `VideoEndpoints.cs`, and implement `GET /api/channels/me/analytics/timeseries` with retention metrics from `WatchHistories`
- [ ] **T003** [US2] Implement `GET/PUT /api/notifications/preferences`, `DELETE /api/notifications/{id}`, `POST/DELETE /api/notifications/devices`, and `BackgroundPushService` (Expo Push HTTP API) respecting user preferences
- [ ] **T004** [P] [US1, US2] Add xUnit tests for view deduplication, daily stats aggregation, retention calculation, preference opt-out enforcement, and Expo Push HTTP dispatch

## Phase 2 — Web Theme, Cold-Start, Analytics Charts, SEO & WCAG 2.1 AA (`frontend/`)

- [ ] **T005** [US1, US2] Add 7d/28d/90d Analytics charts & retention table in `/studio`, notification delete in `Navbar`, and Notification Preferences tab in `/settings`
- [ ] **T006** [P] [US4] Implement Light/Dark/System theme switcher (fixing `globals.css`), `ColdStartBanner`, dynamic `document.title`, OpenGraph/Twitter metadata, and `public/.well-known/` App Link manifests
- [ ] **T007** [US4] Complete WCAG 2.1 AA accessibility pass (`htmlFor`/`id`, icon `aria-label`, `role="tablist"`/`tab`, `aria-expanded`, `aria-pressed`, `aria-live`, skip-to-content link) and add `@axe-core/playwright` audit

## Phase 3 — Mobile Native Push, Deep Links, Offline Downloads & Charts (`mobile/`)

- [ ] **T008** [US2, US3] Configure `associatedDomains` & Android `intentFilters` in `mobile/app.json`, integrate `expo-notifications` (`pushNotifications.ts`), and add Notification Preferences UI in `settings.tsx`
- [ ] **T009** [US3] Build Offline Downloads manager (`expo-file-system`, `downloadsSlice.ts`, `app/downloads.tsx`), `OfflineBanner` (`expo-network`), `system` theme sync (`useColorScheme()`), and `expo-haptics`
- [ ] **T010** [US1] Add 7d/28d/90d Analytics charts & retention breakdown to `mobile/app/(tabs)/studio.tsx` and notification swipe-to-delete in `notifications.tsx`

## Phase 4 — Verification

- [ ] **T011** Run full xUnit, Playwright (including axe-core), and Mobile Jest verification suites; update `000-platform-baseline/`
