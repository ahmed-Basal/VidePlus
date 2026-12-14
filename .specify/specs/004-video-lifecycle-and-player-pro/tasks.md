# Implementation Tasks: Video Lifecycle, Rich Metadata & Pro Player

- **Spec**: `./spec.md` · **Plan**: `./plan.md`

---

## Phase 1 — Backend Video Lifecycle, Metadata & Captions

- [ ] **T001** [US1, US2] Create EF Core migration adding `Visibility`, `ScheduledAtUtc`, `NotifiedSubscribersAtUtc`, `DurationSeconds`, `TagsJson`, `ChaptersJson` to `Video`, plus `VideoCaptions` table & indexes
- [ ] **T002** [US1] Implement centralized `VideoVisibilityFilter` across all feed/search/watch/stream/HLS endpoints and add `ScheduledPublishService` background worker
- [ ] **T003** [US2] Add `.vtt` caption validation (`WEBVTT` header) + `POST/DELETE /api/videos/{id}/captions`, `?tag=` filter, and Blob-backed HLS output + `POST /api/videos/{id}/hls/retry`
- [ ] **T004** [P] [US1, US2] Add xUnit tests verifying `Private`/`Draft`/`Unlisted`/`Scheduled` access rules, caption validation, and tag filtering

## Phase 2 — Web Pro Player & Upload Studio (`frontend/`)

- [ ] **T005** [P] [US2] Add duration badges & visibility pills (in Studio) to `VideoCard.tsx` and update `frontend/src/lib/types.ts`
- [ ] **T006** [US3] Build `useQueueStore.ts`, global docked `<MiniPlayer>`, and Up Next Queue drawer on Web (achieving parity with Mobile)
- [ ] **T007** [US3] Upgrade `WatchClient.tsx` with `?t=` deep seek, Share-at-timestamp modal, PiP button, Loop toggle, Keyboard Shortcuts, Captions `<track>`, clickable description timestamps/chapters, and Autoplay Next 5s countdown
- [ ] **T008** [US1, US2, US3] Upgrade `VideoForm.tsx` with drag-and-drop zones, visual progress bars, cancel/abort, client duration & canvas auto-thumbnail capture, Visibility/Schedule picker, Tags, and Captions upload

## Phase 3 — Mobile Native Pro Player (`mobile/`)

- [ ] **T009** [P] [US4] Configure `expo-video` background playback & PiP in `mobile/app.json`, install `expo-screen-orientation`, and persist `WatchQueueStore` to `AsyncStorage` (wiring `setCurrentVideo` & `playPrevious`)
- [ ] **T010** [US4] Upgrade `PlayerContext.tsx` (`staysActiveInBackground`, `showNowPlayingNotification`, `playToEnd` Autoplay Next) and `watch/[id].tsx` (double-tap `±10s`, swipe-down minimize, fullscreen landscape toggle, clickable chapters, share with `?t=`)
- [ ] **T011** [US1, US2] Add duration badges to `VideoCard.tsx` and Visibility/Schedule/Tags/Captions controls to `mobile/src/components/VideoForm.tsx`

## Phase 4 — Verification

- [ ] **T012** Add Playwright E2E tests (visibility privacy enforcement, keyboard shortcuts, mini-player, `?t=` share) and Mobile Jest tests; update `000-platform-baseline/`
