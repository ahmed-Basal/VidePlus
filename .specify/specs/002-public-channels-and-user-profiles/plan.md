# Technical Implementation Plan: Public Channel Pages, Branding & User Account Settings

- **Spec Reference**: `./spec.md`
- **Status**: `Draft`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Uses existing Azure Blob `vidpulse-thumbnails` container & Azure SQL. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | Extends `Channels` & `Auth` slices + additive EF Core migration. |
| Art. III — Security, Auth & Rate Limits | PASS | Password confirmation on sensitive ops; `"auth"` rate limit; magic-byte validation. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | Static `/channel` shell + `server.mjs` rewrite `/channel/[^/]+`. |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | Adds `app/channel/[id].tsx` & `app/settings.tsx` + RTK Query endpoints. |
| Art. VI — Cross-Platform Parity | PASS | Full parity across Web & Mobile. |
| Art. VII — Testing & CI/CD Gates | PASS | xUnit integration + Playwright + Mobile Jest tests planned. |

---

## 2. Architecture & Component Design

### Data Model & Schema Changes
- `Channals` table: add `Handle` (`nvarchar(40)`, unique filtered index), `AvatarUrl` (`nvarchar(500)`), `BannerUrl` (`nvarchar(500)`). Backfill existing channels with slugified unique handles.
- `AspNetUsers` table: add `AvatarUrl` (`nvarchar(500)`), `Bio` (`nvarchar(300)`).
- `RefreshTokens` table: add `DeviceInfo` (`nvarchar(200)`) and `IpAddress` (`nvarchar(64)`) to display active sessions.

### API Contracts
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/channels/{idOrHandle}` | Public | None | `PublicChannelDto { id, handle, name, about, avatarUrl, bannerUrl, createdAt, subscribersCount, totalVideos, totalViews, isSubscribed, isOwner }` |
| `GET` | `/api/channels/{id}/videos` | Public | None | `?sort=newest\|views&page=1&pageSize=12` → paginated `VideoCardDto[]` |
| `GET` | `/api/subscriptions` | Auth | None | `?page=1&pageSize=30` → `{ items: SubscribedChannelDto[], totalCount }` |
| `PUT` | `/api/channels/me` | Auth | `mutations` | `{ name, handle?, about?, avatarUrl?, bannerUrl? }` |
| `PUT` | `/api/users/me` | Auth | `mutations` | `{ name, userName, bio?, avatarUrl? }` → updated `UserDto` |
| `POST` | `/api/auth/change-password` | Auth | `auth` | `{ currentPassword, newPassword }` → `{ success: true }` |
| `GET` | `/api/auth/sessions` | Auth | None | `SessionDto[] { id, deviceInfo, createdAtUtc, expiresAtUtc, isCurrent }` |
| `DELETE` | `/api/auth/sessions/{id}` | Auth | `mutations` | `{ success: true }` |
| `DELETE` | `/api/users/me` | Auth | `auth` | `{ password }` → `{ success: true }` (reuses transactional user cleanup service) |

### Web & Mobile Integration
- **Web**:
  - `frontend/src/app/channel/page.tsx` + `ChannelClient.tsx` + rewrite in `server.mjs` (`/channel/[^/]+/?` → `out/channel/index.html`) & `staticwebapp.config.json`.
  - `frontend/src/app/settings/page.tsx` with Profile, Security (Change Password & Sessions), and Danger Zone (Delete Account) tabs.
  - Make channel name/avatar clickable links in `VideoCard`, `WatchClient`, `history`, `playlists`, and add subscribed channels strip in `/subscriptions`.
- **Mobile**:
  - `mobile/app/channel/[id].tsx` (banner, avatar, subscribe, Videos/About tabs).
  - `mobile/app/settings.tsx` linked from `library.tsx` Account Card.
  - Subscribed channels horizontal carousel at top of `subscriptions.tsx`.
  - Add avatar/banner picker (`expo-image-picker`) & `@handle` field to `studio.tsx` Channel tab.
