# Implementation Tasks: Threaded Comments, Liked Videos & Advanced Discovery

- **Spec**: `./spec.md` · **Plan**: `./plan.md`

---

## Phase 1 — Backend & Database

- [ ] **T001** [US1, US2] Create EF Core migration adding `Comment` threading/pin/heart/edit columns, `CommentLikes` table, `LikesDislikes.CreatedAtUtc`, and `AspNetUsers.WatchHistoryPaused` with supporting indexes
- [ ] **T002** [US1] Implement paginated comments/replies, edit, comment like, creator pin, and creator heart endpoints in `InteractionEndpoints.cs` + SSE `Reply`/`CommentHeart` notifications
- [ ] **T003** [US2, US3] Implement `GET /api/videos/liked`, `GET /api/videos/trending`, `GET /api/search/suggestions`, date/duration/channel filters on `GET /api/videos`, and paginated `GET /api/history` + `PATCH /api/history/pause`
- [ ] **T004** [P] [US1-US3] Add xUnit tests for threaded comments, single-pin invariant, comment edit ownership, liked videos ordering, and paused watch history

## Phase 2 — Web Frontend (`frontend/`)

- [ ] **T005** [P] [US1-US3] Update `frontend/src/lib/types.ts` for threaded comments, liked videos, trending, and search suggestions
- [ ] **T006** [US1] Extract `<CommentSection>` in `frontend/src/components/CommentSection.tsx` with Top/Newest sort, replies, edit, like, creator heart/pin, and "Load more"
- [ ] **T007** [US2] Build `/liked` page, add Watch History pagination & Pause toggle on `/history`, and add Liked Videos nav item
- [ ] **T008** [US3] Add debounced search autocomplete + recent searches in `Navbar.tsx` and Trending + Date/Duration filters + channel search results in `HomeFeedClient.tsx`

## Phase 3 — Mobile App (`mobile/`)

- [ ] **T009** [P] [US1-US3] Add RTK Query endpoints & optimistic patches for comment likes/replies/edit/pin/heart, liked videos, trending, suggestions, and history pause
- [ ] **T010** [US1, US2] Upgrade `watch/[id].tsx` comments UI, build `mobile/app/liked.tsx`, and add pagination + Pause toggle to `history.tsx`
- [ ] **T011** [US3] Add search autocomplete dropdown, channel results, Trending sort, and filter sheet to `mobile/app/(tabs)/index.tsx`

## Phase 4 — Verification

- [ ] **T012** Add Playwright E2E + Mobile Jest tests covering replies/edit/pin, Liked Videos, and search filters; update `000-platform-baseline/`
