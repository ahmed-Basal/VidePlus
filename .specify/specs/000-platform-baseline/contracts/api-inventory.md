# API Contracts Baseline (52 Endpoints)

Source: `backend/src/VidPulse.Api/Program.cs` & `Features/*/*Endpoints.cs`.

---

## 1. Health (1)
| Method | Route | Auth | Rate Limit | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | None | `{ status, app, architecture, cloud, sseEnabled, emailProvider, emailConfigured, blobConfigured }` |

## 2. Auth & Email (9) — `Features/Auth/AuthEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `auth` | `{ name, userName, email, password }` → `AuthResponse` + cookies + verification email |
| `POST` | `/api/auth/login` | Public | `auth` | `{ identifier, password }` → `AuthResponse` + cookies |
| `POST` | `/api/auth/refresh` | Public | None *(gap)* | `{ refreshToken? }` or cookie → rotated `AuthResponse` |
| `POST` | `/api/auth/logout` | Public | None *(gap)* | `{ refreshToken? }` or cookie → `{ success: true }` |
| `GET` | `/api/auth/me` | Auth | None | `UserDto` |
| `POST` | `/api/auth/verify-email` | Public | `auth` | `{ userId, token }` → `{ verified, message }` |
| `POST` | `/api/auth/resend-verification` | Auth | `auth` | `{ sent, mode, message }` |
| `POST` | `/api/auth/forgot-password` | Public | `auth` | `{ email }` → `{ message }` |
| `POST` | `/api/auth/reset-password` | Public | `auth` | `{ email, token, newPassword }` → `{ success, message }` |

## 3. Videos & Streaming (10) — `Features/Videos/VideoEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/videos` | Public | None | `?search&categoryId&sort&page&pageSize` → `{ items, categories, page, pageSize, totalCount, totalPages }` |
| `GET` | `/api/videos/subscriptions` | Auth | None | `?page&pageSize` → `{ items, subscribedChannelCount, page, pageSize, totalCount, totalPages }` |
| `GET` | `/api/videos/{id}` | Public | None | `VideoDetailDto` (increments `Views += 1`) |
| `GET` | `/api/videos/{id}/stream` | Public | None | HTTP 206 byte-range binary or 302 redirect |
| `GET` | `/api/videos/{id}/hls-status` | Public | None | `{ status, hlsManifestUrl }` |
| `GET` | `/api/videos/{id}/hls/{fileName}` | Public | None | `.m3u8` / `.ts` segment stream |
| `POST` | `/api/videos` | Auth | `mutations` | `{ title, description, categoryId, videoUrl, thumbnailUrl? }` → `201 { id, title }` + SSE/email fan-out |
| `PUT` | `/api/videos/{id}` | Owner/Admin | `mutations` | `{ title, description, categoryId, videoUrl, thumbnailUrl? }` → `{ id, title }` |
| `DELETE` | `/api/videos/{id}` | Owner/Admin | `mutations` | `{ success: true }` |
| `POST` | `/api/videos/upload` | Auth | `upload` | Multipart `file` + `kind` (`video`\|`image`) → `{ url }` |

## 4. Channels (5) — `Features/Channels/ChannelEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/channels/me` | Auth | None | `{ id, name, about, createdAt, subscribersCount }` |
| `PUT` | `/api/channels/me` | Auth | None *(gap)* | `{ name, about? }` → `{ id, name, about }` |
| `GET` | `/api/channels/me/videos` | Auth | None | `?search&sort&page&pageSize` → paginated studio videos |
| `GET` | `/api/channels/me/analytics` | Auth | None | `{ id, name, subscribersCount, totalVideos, totalViews, totalLikes, totalDislikes, totalComments, topVideos, viewsByCategory }` |
| `POST` | `/api/channels/{id}/subscribe` | Auth | None *(gap)* | `{ isSubscribed, subscribersCount }` + SSE notify |

## 5. Interactions (3) — `Features/Interactions/InteractionEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/videos/{id}/like` | Auth | None *(gap)* | `{ isLike }` → `{ likesCount, dislikesCount, isLiked, isDisliked }` + SSE notify |
| `POST` | `/api/videos/{id}/comments` | Auth | None *(gap)* | `{ content }` → `201 CommentDto` + SSE & email notify |
| `DELETE` | `/api/comments/{id}` | Author/Owner/Mod/Admin | None *(gap)* | `{ success: true }` |

## 6. Watch History (4) — `Features/History/HistoryEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/history` | Auth | None | `{ items: WatchHistoryItemDto[<=50] }` |
| `POST` | `/api/history/{videoId}` | Auth | `mutations` | `{ progressSeconds, durationSeconds }` → `{ success: true }` |
| `DELETE` | `/api/history/{videoId}` | Auth | `mutations` | `{ success: true }` |
| `DELETE` | `/api/history` | Auth | `mutations` | `{ success: true }` |

## 7. Playlists (7) — `Features/Playlists/PlaylistEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/playlists` | Auth | None | `PlaylistSummaryDto[]` (auto-creates Watch Later) |
| `GET` | `/api/playlists/{id}` | Owner | None | `{ id, name, isWatchLater, createdAtUtc, items }` |
| `POST` | `/api/playlists` | Auth | `mutations` | `{ name }` → `201 PlaylistSummaryDto` |
| `DELETE` | `/api/playlists/{id}` | Owner | `mutations` | `{ success: true }` |
| `POST` | `/api/playlists/{id}/videos` | Owner | `mutations` | `{ videoId }` → `{ success: true }` |
| `DELETE` | `/api/playlists/{id}/videos/{videoId}` | Owner | `mutations` | `{ success: true }` |
| `POST` | `/api/playlists/watch-later/{videoId}` | Auth | `mutations` | `{ isInWatchLater, playlistId }` |

## 8. Notifications (5) — `Features/Notifications/NotificationEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/notifications/ticket` | Auth | None *(gap)* | `{ ticket, expiresInSeconds: 30 }` |
| `GET` | `/api/notifications/stream` | Ticket | None *(gap)* | `text/event-stream` (`connected`, `notification`, `: keepalive`) |
| `GET` | `/api/notifications` | Auth | None | `{ items[<=30], unreadCount }` |
| `PATCH` | `/api/notifications/{id}/read` | Auth | None *(gap)* | `{ success: true }` |
| `PATCH` | `/api/notifications/read-all` | Auth | None *(gap)* | `{ success: true }` |

## 9. Admin & Categories (8) — `Features/Admin/AdminEndpoints.cs`
| Method | Route | Auth | Rate Limit | Request / Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/categories` | Public | None | `[{ id, name, videoCount }]` |
| `GET` | `/api/admin/users` | Admin | None | `?search` → user list with roles & video counts |
| `PUT` | `/api/admin/users/{id}/roles` | Admin | None | `{ roles }` → `{ id, roles }` |
| `DELETE` | `/api/admin/users/{id}` | Admin | None | `{ success: true }` |
| `POST` | `/api/admin/categories` | Admin | None | `{ name }` → `201 { id, name }` |
| `PUT` | `/api/admin/categories/{id}` | Admin | None | `{ name }` → `{ id, name }` |
| `DELETE` | `/api/admin/categories/{id}` | Admin | None | `{ success: true }` |
| `POST` | `/api/admin/email/test` | Admin | None | `{ toEmail }` → `EmailSendResult` |
