# Implementation Tasks: Public Channel Pages, Branding & User Account Settings

- **Spec**: `./spec.md` · **Plan**: `./plan.md`

---

## Phase 1 — Backend & Database

- [x] **T001** [US1, US2, US4] Add `Handle`, `AvatarUrl`, `BannerUrl` to `Channel`, `AvatarUrl`/`Bio` to `AppUser`, and `DeviceInfo`/`IpAddress` to `RefreshToken` via EF Core migration with handle backfill
- [x] **T002** [US1, US2, US3] Implement `GET /api/channels/{idOrHandle}`, `GET /api/channels/{id}/videos`, `GET /api/subscriptions`, and extend `PUT /api/channels/me` + `VideoCardDto`/`VideoDetailDto` in `ChannelEndpoints.cs` & `VideoEndpoints.cs`
- [x] **T003** [US4] Implement `PUT /api/users/me`, `POST /api/auth/change-password`, `GET/DELETE /api/auth/sessions`, and `DELETE /api/users/me` in `AuthEndpoints.cs` (sharing transactional cleanup helper with `AdminEndpoints.cs`)
- [x] **T004** [P] [US1-US4] Add xUnit tests covering public channel lookup by ID & `@handle`, handle uniqueness, change-password session revocation, and self-service account deletion

## Phase 2 — Web Frontend (`frontend/`)

- [x] **T005** [P] [US1-US4] Update `frontend/src/lib/types.ts` and add `/channel/*` rewrites in `frontend/server.mjs` and `frontend/public/staticwebapp.config.json`
- [x] **T006** [US1, US3] Create `/channel` page (`ChannelClient.tsx`), link channel names/avatars across `VideoCard`, `WatchClient`, `history`, `playlists`, and add subscribed channels bar to `/subscriptions`
- [x] **T007** [US2] Upgrade `/studio` Channel Settings tab with `@handle`, avatar upload, and banner upload previews
- [x] **T008** [US4] Create `/settings` page (Profile, Change Password, Active Sessions, Delete Account) and add link in `Navbar.tsx`

## Phase 3 — Mobile App (`mobile/`)

- [x] **T009** [P] [US1-US4] Add DTOs and RTK Query hooks in `mobile/src/types/api.ts` and `mobile/src/store/api/vidpulseApi.ts`
- [x] **T010** [US1, US3] Build `mobile/app/channel/[id].tsx`, link channels from `VideoCard`/`watch/[id]`, and add subscribed channels strip to `subscriptions.tsx`
- [x] **T011** [US2, US4] Add avatar/banner/`@handle` editing to `studio.tsx` and build `mobile/app/settings.tsx` linked from `library.tsx`

## Phase 4 — Verification

- [x] **T012** Add Playwright E2E tests for Public Channel navigation + Change Password + Settings and Mobile Jest tests; update `000-platform-baseline/`
