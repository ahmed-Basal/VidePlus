# Feature Specification: Threaded Comments, Liked Videos & Advanced Discovery

- **Spec ID**: `003-advanced-comments-and-engagement`
- **Priority**: `P1`
- **Status**: `Planned`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN)`

---

## 1. Problem Statement & Business Value

VidPulse currently supports only flat, unpaginated, non-editable comments loaded wholesale on `GET /api/videos/{id}` (causing unbounded payloads on popular videos), has no **Liked Videos** library, lacks a **Trending** feed, and offers only basic substring search without autocomplete, channel results, or date/duration filters.

---

## 2. User Stories & Acceptance Criteria

### US1 — Threaded Comments, Editing, Likes, Creator Heart & Pinning
**As a** viewer or creator,
**I want to** reply to comments, edit my own comments, like comments, sort by Top/Newest, and (as the video creator) pin or heart standout comments,
**So that** discussions feel alive and scale cleanly on busy videos.

**Acceptance Criteria**:
- **Given** a video with >20 comments, **When** opening `/watch`, **Then** comments load via dedicated paginated `GET /api/videos/{id}/comments?sort=top|newest&page=1&pageSize=20` with pinned comment always first and lazy-loaded replies (`GET /api/comments/{id}/replies`).
- **Given** a comment author, **When** editing within `PUT /api/comments/{id}`, **Then** content updates and displays an `(edited)` indicator (`updatedAtUtc`).
- **Given** any signed-in user, **When** toggling `POST /api/comments/{id}/like`, **Then** `likesCount` and `isLiked` update optimistically.
- **Given** the video's creator, **When** toggling `POST /api/comments/{id}/pin` or `/heart`, **Then** at most one comment is pinned per video and hearted comments show the creator's avatar badge + trigger an SSE notification to the commenter.

### US2 — Liked Videos Library (`/liked`) & Watch History Controls
**As a** signed-in user,
**I want** a Liked Videos page and pagination + pause toggle for Watch History,
**So that** I can revisit videos I liked and control whether watch history is recorded.

**Acceptance Criteria**:
- **Given** a user who liked videos, **When** visiting `/liked` (Web) or Library → Liked Videos (Mobile), **Then** `GET /api/videos/liked?page=&pageSize=` renders their liked videos ordered by most recently liked with quick unlike.
- **Given** `/history`, **When** a user has >50 watched videos, **Then** pagination loads older items; toggling **Pause Watch History** prevents `POST /api/history/{videoId}` from persisting new entries until resumed.

### US3 — Trending Feed, Search Autocomplete & Multi-Entity Filtering
**As a** viewer,
**I want** a Trending feed, search suggestions as I type, channel matches in search results, and upload-date / duration filters,
**So that** I can discover relevant content and creators quickly.

**Acceptance Criteria**:
- **Given** Home Feed / Explore, **When** selecting **Trending** (`GET /api/videos/trending`), **Then** videos are ranked by recent engagement velocity (views + likes + comments weighted by recency).
- **Given** a user typing ≥2 characters in the search bar, **When** debounced (250ms), **Then** `GET /api/search/suggestions?q=` returns up to 8 matching video titles & channel names.
- **Given** search results, **When** filtering by upload date (`today` / `week` / `month` / `year`) or duration (`short <4m` / `medium 4–20m` / `long >20m`), **Then** results filter accurately and display matching channels above videos.

---

## 3. Functional Requirements

- **FR-001**: Extend `Comment` with `ParentCommentId` (self-FK, 1-level threading), `UpdatedAtUtc`, `IsPinned`, `IsCreatorHearted`; add `CommentLikes (AppUserId, CommentId, CreatedAtUtc)` table.
- **FR-002**: Add `CreatedAtUtc` to `LikesDislikes` and `WatchHistoryPaused` (`bool`) to `AppUser`.
- **FR-003**: Paginate comments (`GET /api/videos/{id}/comments`, `GET /api/comments/{id}/replies`), history (`GET /api/history?page=&pageSize=`), and notifications (`GET /api/notifications?page=&pageSize=`).
- **FR-004**: Add `GET /api/videos/liked`, `GET /api/videos/trending`, `GET /api/search/suggestions`, and extend `GET /api/videos` with `uploadedAfter`, `durationBucket`, and matching `channels[]` summary when `search` is non-empty.
- **FR-005**: Add `"Reply"` and `"CommentHeart"` notification types pushed via SSE & optional email.

## 4. Non-Functional Requirements

- **NFR-001**: Removing unbounded comments from `GET /api/videos/{id}` MUST cut Watch page initial payload size and query latency; keep `commentsCount` on `VideoDetailDto`.
- **NFR-002**: All comment mutations MUST use `"mutations"` rate limiting and enforce 2,000-character max length.

## 5. Out of Scope

- Full-text search engine infrastructure (Azure AI Search / Elasticsearch — exceeds `$0/mo` budget; use indexed SQL `LIKE` + prefix indexes).
