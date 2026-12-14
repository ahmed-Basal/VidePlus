# Feature Specification: Public Channel Pages, Branding & User Account Settings

- **Spec ID**: `002-public-channels-and-user-profiles`
- **Priority**: `P1`
- **Status**: `Implemented`
- **Target Layers**: `Backend (.NET 10) | Web (Next.js 15) | Mobile (Expo/RN)`

---

## 1. Problem Statement & Business Value

Today in VidPulse, channel names shown on video cards, watch pages, watch history, and playlists are **non-clickable plain text** — there is no public channel page (`/channel/:id` or `/@handle`), no channel avatar or banner image, and no way to view a list of channels you subscribe to. Likewise, signed-in users have **no Account/Profile Settings page** to update their profile, upload an avatar, change their password, manage active login sessions, or delete their account.

---

## 2. User Stories & Acceptance Criteria

### US1 — Public Channel Profile & Videos Page
**As a** viewer (Guest or signed-in user),
**I want to** click any channel name or avatar to visit that creator's public channel page,
**So that** I can browse all of their videos, read their bio, see their stats, and subscribe/unsubscribe.

**Acceptance Criteria**:
- **Given** any `VideoCard`, `WatchClient`, `History`, or `Playlist` item, **When** a user clicks the channel name/avatar, **Then** they navigate to `/channel/{id}` (or `/@{handle}` on Web, `/channel/[id]` on Mobile).
- **Given** a public channel page, **When** loaded, **Then** it displays banner, avatar, channel name, `@handle`, subscriber count, video count, total views, join date, Subscribe/Unsubscribe toggle, and tabs (**Videos** sorted by Newest/Popular, **Playlists** once public playlists exist, **About**).

### US2 — Channel Branding (Avatar, Banner & `@handle`)
**As a** creator,
**I want to** customize my channel `@handle`, avatar, and banner image in Creator Studio,
**So that** my channel has a recognizable identity across feeds and watch pages.

**Acceptance Criteria**:
- **Given** Creator Studio → Channel Settings, **When** a creator uploads an avatar/banner (validated image <= 5 MB) or sets a unique `@handle` (`^[a-z0-9._-]{3,30}$`), **Then** the images persist via `IMediaStorageService` and immediately appear across video cards, watch pages, and channel headers.

### US3 — Subscribed Channels Directory
**As a** signed-in viewer,
**I want to** view and manage all channels I am subscribed to (sidebar/strip on Subscriptions page),
**So that** I can jump directly to a specific creator or unsubscribe easily.

**Acceptance Criteria**:
- **Given** `/subscriptions` on Web & Mobile, **When** loaded, **Then** a horizontal/sidebar list of subscribed channels (`GET /api/subscriptions`) displays avatar, channel name, and navigates to that channel's page.

### US4 — User Account & Security Settings (`/settings`)
**As a** signed-in user,
**I want** a dedicated Account Settings screen to edit my profile, change my password, view/revoke active sessions, or delete my account,
**So that** I have full self-service control over my identity and security.

**Acceptance Criteria**:
- **Given** `/settings` (Web) or Library → Account Settings (Mobile), **When** updating Display Name, Username, or Avatar, **Then** changes persist and reflect in Auth state immediately.
- **Given** Change Password form, **When** supplying valid current password + new password, **Then** password updates and all other active refresh sessions are revoked.
- **Given** Active Sessions list, **When** clicking "Sign out all other devices", **Then** all other refresh tokens for the user are revoked.
- **Given** Delete Account action with password confirmation, **Then** the user's account and owned content are cleanly deleted and the session signs out.

---

## 3. Functional Requirements

- **FR-001**: Add `Handle` (unique, nullable/auto-backfilled), `AvatarUrl`, `BannerUrl` to `Channel`, and `AvatarUrl`, `Bio` to `AppUser`.
- **FR-002**: Expose `GET /api/channels/{idOrHandle}`, `GET /api/channels/{id}/videos`, and `GET /api/subscriptions` (paginated subscribed channels list).
- **FR-003**: Expose `PUT /api/users/me`, `POST /api/auth/change-password`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/{id}`, `DELETE /api/auth/sessions` (revoke others), and `DELETE /api/users/me`.
- **FR-004**: Include `channelAvatarUrl` and `channelHandle` in `VideoCardDto` and `VideoDetailDto`.
- **FR-005**: Add `/channel` (`/channel/:id` rewrite in `frontend/server.mjs` & `staticwebapp.config.json`) and `/settings` on Web, plus `mobile/app/channel/[id].tsx` and `mobile/app/settings.tsx` on Mobile.

## 4. Non-Functional Requirements

- **NFR-001**: `@handle` lookup MUST use a unique case-insensitive index on `Channals.Handle`.
- **NFR-002**: `POST /api/auth/change-password` and `DELETE /api/users/me` MUST use `"auth"` rate limiting and require current password verification.
- **NFR-003**: Avatar/banner uploads MUST reuse existing magic-byte image validation (5 MB cap, SHA-256 dedup).

## 5. Out of Scope

- Channel community posts, channel memberships/monetization, multi-channel per user switching.
