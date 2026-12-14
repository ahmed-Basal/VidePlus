# Data Model Baseline (As-Is)

Source: `backend/src/VidPulse.Api/Infrastructure/Data/Entities.cs`, `AppDbContext.cs`, `DatabaseInitializer.cs`.

---

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    AspNetUsers ||--o| Channals : "owns (no unique idx)"
    AspNetUsers ||--o{ Subscriptions : "subscribes (no FK)"
    AspNetUsers ||--o{ Comments : "posts"
    AspNetUsers ||--o{ LikesDislikes : "reacts (no FK)"
    AspNetUsers ||--o{ RefreshTokens : "holds (no FK)"
    AspNetUsers ||--o{ Notifications : "receives (no FK)"
    AspNetUsers ||--o{ WatchHistories : "tracks"
    AspNetUsers ||--o{ Playlists : "creates (no FK)"

    Channals ||--o{ videos : "publishes"
    Channals ||--o{ Subscriptions : "receives"
    Categories ||--o{ videos : "categorizes"

    videos ||--o{ Comments : "has (no FK)"
    videos ||--o{ LikesDislikes : "receives (no FK)"
    videos ||--o{ WatchHistories : "recorded_in"
    videos ||--o{ PlaylistVideos : "saved_in"

    Playlists ||--o{ PlaylistVideos : "contains"
```

---

## 2. Table Inventory & Observed Schema Quirks

| Entity | SQL Table | PK | Key Columns | Observed Quirks / Debt (Addressed in Specs `001`–`006`) |
| :--- | :--- | :--- | :--- | :--- |
| `AppUser` | `AspNetUsers` | `Id` (int) | `Name`, `UserName`, `Email`, `EmailConfirmed`, `CreateAt` | Typo `CreateAt`; missing `AvatarUrl`, `Bio`, `IsBanned`, `BannedReason`, `NotificationPrefsJson`. |
| `AppRole` | `AspNetRoles` | `Id` (int) | `Name`, `CreateAt` | Seeded roles: `Admin`, `Moderator`, `User`. |
| `Channel` | `Channals` | `Id` (int) | `Name`, `About`, `CreatedAt`, `AppUserId` | Legacy typo table name; missing unique index on `AppUserId`; missing `Handle`, `AvatarUrl`, `BannerUrl`. |
| `Subscription` | `Subscriptions` | `(AppUserId, ChannalId)` | `AppUserId`, `ChannalId` | Legacy typo column `ChannalId`; missing FK on `AppUserId`; missing `CreatedAtUtc` (blocks time-series analytics). |
| `Category` | `Categories` | `Id` (int) | `Name` | Missing unique index on `Name`. |
| `Video` | `videos` | `Id` (int) | `Title`, `Description`, `ThumbnailUrl`, `VideoUrl`, `HlsManifestUrl`, `HlsStatus`, `Views`, `CategoryId`, `ChannelId`, `CreatedAt` | Missing indexes on `CreatedAt`, `Views`; missing `Visibility`, `ScheduledAtUtc`, `DurationSeconds`, `TagsJson`, `ChaptersJson`, `CaptionsUrl`. |
| `Comment` | `Comments` | `Id` (int) | `AppUserId`, `VideoId`, `Content`, `PostAt` | Missing FK & index on `VideoId`; unbounded `Content`; missing `ParentCommentId`, `UpdatedAtUtc`, `IsPinned`, `IsCreatorHearted`. |
| `LikeDislike` | `LikesDislikes` | `(AppUserId, VideoId)` | `AppUserId`, `VideoId`, `like` | Missing FKs & index on `VideoId`; missing `CreatedAtUtc`. |
| `RefreshToken` | `RefreshTokens` | `Id` (int) | `UserId`, `TokenHash`, `ExpiresAtUtc`, `CreatedAtUtc`, `RevokedAtUtc`, `ReplacedByTokenHash` | Missing FK on `UserId`, index on `ExpiresAtUtc`, `FamilyId`, and TTL purge job. |
| `Notification` | `Notifications` | `Id` (int) | `RecipientUserId`, `ActorUserId`, `ActorName`, `Type`, `Message`, `TargetUrl`, `IsRead`, `CreatedAtUtc` | Composite index `(RecipientUserId, IsRead, CreatedAtUtc)` exists; missing FKs. |
| `WatchHistory` | `WatchHistories` | `(AppUserId, VideoId)` | `ProgressSeconds`, `DurationSeconds`, `WatchedAtUtc` | Schema drift: `DatabaseInitializer.cs` raw SQL omits FKs declared in `AppDbContext.cs`. |
| `Playlist` | `Playlists` | `Id` (int) | `AppUserId`, `Name`, `IsWatchLater`, `CreatedAtUtc` | Non-unique `(AppUserId, IsWatchLater)` index; missing `Description`, `Visibility`, FK on `AppUserId`. |
| `PlaylistVideo` | `PlaylistVideos` | `(PlaylistId, VideoId)` | `PlaylistId`, `VideoId`, `AddedAtUtc` | Schema drift: raw SQL omits FK on `VideoId`; missing `Position` column for custom ordering. |
