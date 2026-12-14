# Technical Implementation Plan: Threaded Comments, Liked Videos & Advanced Discovery

- **Spec Reference**: `./spec.md`
- **Status**: `Draft`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Pure SQL indexed queries; zero paid search/cache services. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | Extends `Interactions`, `Videos`, `History`; indexed `CommentLikes` & `ParentCommentId`. |
| Art. III — Security, Auth & Rate Limits | PASS | All new mutations rate-limited; ownership checks on edit/pin/heart. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Adds `/liked`, accessible combobox for search autocomplete, pagination. |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | Adds `app/liked.tsx`, threaded reply drawer, optimistic comment likes. |
| Art. VI — Cross-Platform Parity | PASS | Full feature parity across Web & Mobile. |
| Art. VII — Testing & CI/CD Gates | PASS | xUnit, Playwright, and Jest tests for all new flows. |

---

## 2. Architecture & Component Design

### Data Model & Schema Changes
- `Comments`: add `ParentCommentId` (`int?`, FK → `Comments.Id`, `NoAction` on delete + app-level child delete), `UpdatedAtUtc` (`datetime2?`), `IsPinned` (`bit`), `IsCreatorHearted` (`bit`). Index `(VideoId, ParentCommentId, IsPinned, PostAt)`.
- `CommentLikes` (New): composite PK `(AppUserId, CommentId)`, FK → `Comments.Id` (`Cascade`), `CreatedAtUtc`. Index `(CommentId)`.
- `LikesDislikes`: add `CreatedAtUtc` (`datetime2`, default `SYSUTCDATETIME()`) + index `(AppUserId, like, CreatedAtUtc)`.
- `AspNetUsers`: add `WatchHistoryPaused` (`bit`, default `0`).

### API Contracts
| Method | Route | Auth | Rate Limit | Summary |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/videos/{id}/comments` | Public | None | `?sort=top\|newest&page=1&pageSize=20` → paginated root comments with `replyCount`, `likesCount`, `isLiked`, `isPinned`, `isCreatorHearted` |
| `GET` | `/api/comments/{id}/replies` | Public | None | `?page=1&pageSize=20` → paginated child replies |
| `POST` | `/api/videos/{id}/comments` | Auth | `mutations` | `{ content, parentCommentId? }` → creates root comment or reply (1-level deep; rejects replying to a reply by flattening to root) |
| `PUT` | `/api/comments/{id}` | Author | `mutations` | `{ content }` → updates text & sets `UpdatedAtUtc` |
| `POST` | `/api/comments/{id}/like` | Auth | `mutations` | Toggles `CommentLike` → `{ likesCount, isLiked }` |
| `POST` | `/api/comments/{id}/pin` | VideoOwner | `mutations` | Unpins any previous comment on video, toggles `IsPinned` |
| `POST` | `/api/comments/{id}/heart` | VideoOwner | `mutations` | Toggles `IsCreatorHearted` + notifies comment author |
| `GET` | `/api/videos/liked` | Auth | None | `?page=1&pageSize=12` → paginated liked `VideoCardDto[]` |
| `GET` | `/api/videos/trending` | Public | None | `?categoryId?&page=1&pageSize=12` → recency-weighted engagement score |
| `GET` | `/api/search/suggestions` | Public | None | `?q=` → `{ videos: string[], channels: [{id, name, handle, avatarUrl}] }` |
| `PATCH` | `/api/history/pause` | Auth | `mutations` | `{ paused: bool }` → toggles `WatchHistoryPaused` |

### Web & Mobile Integration
- **Web**: Extract `<CommentSection>` component (sort toggle, inline edit, reply box, expandable replies, like/heart/pin actions, "Load more"); add `/liked` page + Navbar link; upgrade `Navbar` search with debounced autocomplete dropdown + recent searches (localStorage parity with Mobile); add Trending tab & filter chips on `HomeFeedClient`.
- **Mobile**: Add `app/liked.tsx` linked from `library.tsx`; upgrade `watch/[id].tsx` comments with replies/edit/like/heart/pin & pagination; add Trending & upload-date/duration filter modal on Home; add Pause Watch History toggle in `history.tsx`.
