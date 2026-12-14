# Feature Specification: Video Lifecycle, Rich Metadata & Pro Player (Web & Mobile)

- **Spec ID**: `004-video-lifecycle-and-player-pro`
- **Priority**: `P1`
- **Status**: `Planned`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN)`

---

## 1. Problem Statement & Business Value

VidPulse currently publishes every uploaded video immediately as `Public`, lacks video duration badges on cards, has no tags/chapters/captions/auto-thumbnails, and leaves major YouTube-standard player gaps on both platforms:
- **Web** lacks a persistent **Mini-Player**, **Up Next Watch Queue** (already on Mobile), **Picture-in-Picture (PiP)**, **keyboard shortcuts** (`K`/`Space`/`J`/`L`/`M`/`F`/`T`), **Autoplay Next**, **Share at Timestamp (`?t=`)**, **Loop**, and drag-and-drop upload with preview/cancel.
- **Mobile** lacks **background audio playback**, **lock-screen media controls**, properly configured **native PiP**, **fullscreen landscape rotation**, **touch/swipe gestures** (double-tap `±10s`, swipe down to minimize), and **Autoplay Next** (`playToEnd`).

---

## 2. User Stories & Acceptance Criteria

### US1 — Video Privacy, Drafts & Scheduled Publishing
**As a** creator,
**I want to** save videos as `Draft`, `Private`, `Unlisted`, `Public`, or `Scheduled` for a future UTC publish time,
**So that** I can prepare releases privately and share unlisted links before public launch.

**Acceptance Criteria**:
- **Given** a `Private` or `Draft` video, **When** requested by anyone other than the channel owner or an Admin, **Then** `GET /api/videos/{id}` and `/stream` return `403`/`404` and the video is excluded from all public feeds/search/related queries.
- **Given** an `Unlisted` video, **When** visited via direct URL `/watch/{id}`, **Then** anyone can watch it, but it never appears in Home, Trending, Search, Channel Videos, or Related lists.
- **Given** a `Scheduled` video whose `ScheduledAtUtc <= UtcNow`, **When** the background publisher ticks (every 60s), **Then** `Visibility` flips to `Public` and subscriber SSE + email notifications fire once.

### US2 — Duration, Tags, Chapters, Captions (WebVTT) & Auto-Thumbnails
**As a** creator and viewer,
**I want** video cards to display duration badges (`12:34`), videos to support `#tags`, clickable description timestamps/chapters, optional `.vtt` subtitles, and auto-extracted thumbnails when none is uploaded,
**So that** videos are scannable, accessible, and easy to navigate.

**Acceptance Criteria**:
- **Given** an uploaded video, **When** FFmpeg/ffprobe is available (or client reads video metadata duration on upload), **Then** `DurationSeconds` persists on `Video` and displays as a bottom-right badge on every `VideoCard` across Web & Mobile.
- **Given** a video description containing timestamps like `00:00 Intro`, `02:15 Architecture`, **When** rendered on Web & Mobile, **Then** timestamps become clickable seek links and populate a Chapter selector.
- **Given** an uploaded `.vtt` caption track (`POST /api/videos/{id}/captions`), **When** toggled in the player (`CC`), **Then** subtitles render cleanly on both Web (`<track>`) and Mobile.

### US3 — Web Pro Video Player & Upload Studio UX
**As a** Web viewer and creator,
**I want** YouTube-grade player controls (PiP, persistent Mini-Player, Up Next Queue, Keyboard Shortcuts, Autoplay Next with 5s countdown, Share at Current Time `?t=`, Loop) and a modern upload studio (drag-and-drop, visual progress bar, cancel/abort, thumbnail preview),
**So that** watching and publishing on Web feels polished and fast.

**Acceptance Criteria**:
- **Given** `/watch?id=1&t=95`, **When** the player loads, **Then** it seeks directly to `1:35`; clicking **Share** includes an optional `"Start at current time"` checkbox.
- **Given** a Web user pressing `Space`/`K` (play/pause), `J`/`L` (`±10s`), `ArrowLeft`/`ArrowRight` (`±5s`), `M` (mute), `F` (fullscreen), `T` (theater), `C` (captions) outside text inputs, **Then** the player responds immediately.
- **Given** a Web user adding videos to the **Up Next Queue** or minimizing the player, **When** navigating to `/` or `/subscriptions`, **Then** a docked floating Mini-Player continues playback without interruption.
- **Given** a Web video reaches the end with Autoplay enabled, **Then** a 5-second cancelable countdown advances to the next Queue item or top Related video.

### US4 — Mobile Native Pro Video Player
**As a** Mobile viewer,
**I want** background audio, lock-screen media controls, working native PiP, fullscreen landscape mode, double-tap `±10s` seek, swipe-down to minimize, and Autoplay Next,
**So that** the Android/iOS app matches native YouTube ergonomics.

**Acceptance Criteria**:
- **Given** `mobile/app.json`, **Then** `expo-video` config plugin enables `supportsBackgroundPlayback: true` and `supportsPictureInPicture: true`, and `PlayerContext` enables `staysActiveInBackground` & `showNowPlayingNotification`.
- **Given** a Mobile user double-tapping the left/right third of the player, **Then** playback seeks `-10s`/`+10s` with an animated overlay ripple; swiping down minimizes into `MiniPlayerBar`.
- **Given** tapping Fullscreen, **Then** `expo-screen-orientation` unlocks landscape orientation and restores portrait on exit.
- **Given** a video finishes (`playToEnd`), **Then** `PlayerContext` automatically calls `watchQueueStore.playNext()` (or top related video) when Autoplay is enabled.

---

## 3. Functional Requirements

- **FR-001**: Extend `Video` entity with `Visibility` (`Public`, `Unlisted`, `Private`, `Draft`, `Scheduled`), `ScheduledAtUtc`, `DurationSeconds` (`int`), `TagsJson` (`nvarchar(500)`), `ChaptersJson` (`nvarchar(max)`), and `Captions` table (`Id, VideoId, LanguageCode, Label, FileUrl`).
- **FR-002**: Add `ScheduledPublishService : BackgroundService` (60s interval) to transition due scheduled videos to `Public` and fire subscriber notifications once (`NotifiedSubscribersAtUtc`).
- **FR-003**: Enforce visibility filtering consistently across ALL video/feed/search/related/channel/stream/HLS endpoints.
- **FR-004**: Persist HLS manifests/segments to Azure Blob Storage when configured (so HLS survives App Service restarts and scales across replicas).
- **FR-005**: Add Web `useQueueStore` (Zustand, persisted in `sessionStorage`) + global `<MiniPlayer>` in `layout.tsx` + `<ShareModal>` (`?t=`) + keyboard shortcut handler + drag-and-drop `VideoForm` with `AbortController` cancel and live thumbnail preview.
- **FR-006**: Upgrade Mobile `PlayerContext`, `watch/[id].tsx`, `app.json`, and persist MobX `WatchQueueStore` to `AsyncStorage` (plus wire `setCurrentVideo` and `playPrevious`).

## 4. Non-Functional Requirements

- **NFR-001**: Auto-thumbnail extraction via FFmpeg MUST degrade gracefully on Azure F1 Free (client-side `<canvas>` frame capture on Web as a `$0` fallback when no thumbnail is chosen).
- **NFR-002**: Keyboard shortcuts on Web MUST ignore events when focus is inside `<input>`, `<textarea>`, `<select>`, or `contentEditable`.

## 5. Out of Scope

- Live streaming (RTMP/WebRTC), Shorts vertical feed, DRM/Widevine encryption, Chromecast/AirPlay (tracked as optional future spec).
