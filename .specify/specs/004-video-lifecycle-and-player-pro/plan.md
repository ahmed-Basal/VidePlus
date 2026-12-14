# Technical Implementation Plan: Video Lifecycle, Rich Metadata & Pro Player

- **Spec Reference**: `./spec.md`
- **Status**: `Draft`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Client-side duration & canvas thumbnail fallback avoids F1 CPU exhaustion; Blob-backed HLS stays within LRS free/pennies tier. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | Single reusable `VideoVisibilityFilter` extension prevents visibility leaks across slices. |
| Art. III — Security, Auth & Rate Limits | PASS | Strict owner/Admin authorization on `Private`/`Draft`/`Scheduled` streams & HLS segments; `.vtt` magic-header (`WEBVTT`) validation. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Global Mini-Player, accessible shortcuts & captions (`<track>`). |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | `expo-video` plugin updated; Web fallback skips native orientation/background APIs cleanly. |
| Art. VI — Cross-Platform Parity | PASS | Web gains Queue & Mini-Player; Mobile gains Autoplay, Chapters, Captions, Visibility & Duration. |
| Art. VII — Testing & CI/CD Gates | PASS | Visibility RBAC xUnit tests + Playwright shortcut/upload/privacy tests + Mobile Jest tests. |

---

## 2. Architecture & Component Design

### Data Model & Schema Changes
- `videos`: add `Visibility` (`nvarchar(20)`, default `'Public'`), `ScheduledAtUtc` (`datetime2?`), `NotifiedSubscribersAtUtc` (`datetime2?`), `DurationSeconds` (`int`, default `0`), `TagsJson` (`nvarchar(500)?`), `ChaptersJson` (`nvarchar(max)?`). Index `(Visibility, CreatedAt)` and `(Visibility, ScheduledAtUtc)`.
- `VideoCaptions` (New): `Id`, `VideoId` (FK → `videos.Id` Cascade), `LanguageCode` (`nvarchar(12)`), `Label` (`nvarchar(60)`), `FileUrl` (`nvarchar(500)`), `CreatedAtUtc`.

### API Contracts
| Method | Route | Auth | Summary |
| :--- | :--- | :--- | :--- |
| `POST/PUT` | `/api/videos` & `/api/videos/{id}` | Auth / Owner | Accept `visibility`, `scheduledAtUtc`, `durationSeconds`, `tags[]`, `chapters[]` |
| `POST` | `/api/videos/{id}/captions` | Owner/Admin | Multipart `.vtt` upload (validated `WEBVTT` header, max 2 MB) + `languageCode`, `label` |
| `DELETE` | `/api/videos/{id}/captions/{captionId}` | Owner/Admin | Deletes caption row & storage blob |
| `POST` | `/api/videos/{id}/hls/retry` | Owner/Admin | Re-enqueues failed/direct video for HLS when FFmpeg is enabled |
| `GET` | `/api/videos` | Public | Add optional `?tag=` filter; strictly filter `Visibility == Public` |

### Web & Mobile Player Architecture
- **Web**:
  - `frontend/src/stores/useQueueStore.ts` (Zustand): `items`, `currentIndex`, `autoplay`, `miniPlayerVideo`, `enqueue`, `playNext`, `playPrevious`, `reorder`, `remove`, `clear`.
  - `frontend/src/components/MiniPlayer.tsx`: Docked bottom-right player shown when navigating away from `/watch` while minimized.
  - `frontend/src/components/WatchClient.tsx`: Add `?t=` timestamp parsing, Share modal with timestamp toggle, PiP (`video.requestPictureInPicture()`), Loop toggle, Autoplay Next countdown overlay, `<track kind="subtitles">`, clickable chapter/timestamp parser, and `keydown` shortcuts.
  - `frontend/src/components/VideoForm.tsx`: Drag-and-drop file zones, visual progress bar, cancel button (`xhr.abort()`), client-side duration probe (`<video>` metadata) + optional frame-capture thumbnail preview, Visibility/Schedule picker, Tags chips, and Captions manager.
- **Mobile**:
  - `mobile/app.json`: Update `"expo-video"` plugin to `["expo-video", { "supportsBackgroundPlayback": true, "supportsPictureInPicture": true }]`; add `expo-screen-orientation`.
  - `mobile/src/components/PlayerContext.tsx`: Enable `staysActiveInBackground`, `showNowPlayingNotification`, listen to `playToEnd` for Autoplay Next (`watchQueueStore.playNext()`), expose `chapters` & `autoplay` toggle.
  - `mobile/app/watch/[id].tsx`: Implement double-tap left/right `±10s` seek overlays, swipe-down-to-minimize gesture (`react-native-gesture-handler`), fullscreen landscape lock/unlock, clickable timestamps, and Share at current time.
  - Persist `watchQueueStore` to `AsyncStorage` and wire `setCurrentVideo()` + `playPrevious()` in `QueueModal.tsx`.
