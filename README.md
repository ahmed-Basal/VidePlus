<div align="center">

<img src="docs/assets/vidpulse-banner.svg" alt="VidPulse — Full-Stack Video Streaming Platform" width="100%" />

<br />

[![Live Demo](https://img.shields.io/badge/Live_Demo-Azure_Free-0078D4?style=for-the-badge&logo=microsoftazure&logoColor=white)](https://vidpulse-web-ahmed.azurewebsites.net)
[![.NET 10](https://img.shields.io/badge/.NET-10.0-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQL Server](https://img.shields.io/badge/SQL_Server-EF_Core_10-CC292B?style=for-the-badge&logo=microsoftsqlserver&logoColor=white)](https://learn.microsoft.com/ef/core/)
[![Brevo Email](https://img.shields.io/badge/Brevo-REST_API_v3-0B996E?style=for-the-badge)](https://www.brevo.com/)
[![HLS Adaptive](https://img.shields.io/badge/HLS-FFmpeg_%2B_hls.js-10B981?style=for-the-badge&logo=ffmpeg&logoColor=white)](https://ffmpeg.org/)
[![Playwright E2E](https://img.shields.io/badge/Playwright_E2E-7%2F7_Passing-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)](https://playwright.dev/)
[![xUnit](https://img.shields.io/badge/xUnit-13%2F13_Passing-512BD4?style=for-the-badge)](backend/tests/VidPulse.Tests)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](LICENSE)

<p>
  <strong>A full-stack YouTube-inspired video streaming platform</strong> built with <strong>.NET 10 Minimal API Vertical Slices</strong> and <strong>Next.js 15</strong> — deployed 100% on <strong>Azure Free Tier</strong> with Azure SQL Serverless, Azure Blob Storage, Key Vault, Brevo transactional emails, adaptive HLS / HTTP 206 streaming, and real-time SSE notifications.
</p>

<p>
  <a href="https://vidpulse-web-ahmed.azurewebsites.net"><strong>Live Demo (Azure)</strong></a> •
  <a href="https://vidpulse-ahmed.azurewebsites.net/health"><strong>API Health</strong></a> •
  <a href="#-screenshots">Screenshots</a> •
  <a href="#-project-structure">Project Structure</a> •
  <a href="#-key-engineering-highlights">Features</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-testing">Testing</a>
</p>

</div>

---

## 📸 Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Home Feed &amp; Category Discovery</strong><br />
      <sub>Search, category pills, sort by newest/views, live SSE bell</sub>
      <br /><br />
      <img src="docs/screenshots/home-feed.png" alt="VidPulse Home Feed" width="100%" />
    </td>
    <td width="50%" align="center">
      <strong>Watch Player &amp; Interactions</strong><br />
      <sub>Adaptive HLS / HTTP 206 stream, Watch Later, Playlists, Comments</sub>
      <br /><br />
      <img src="docs/screenshots/watch-player.png" alt="VidPulse Watch Player" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>Creator Studio Analytics</strong><br />
      <sub>Real SQL metrics: total views, subscribers, likes, top videos</sub>
      <br /><br />
      <img src="docs/screenshots/creator-studio.png" alt="VidPulse Creator Studio Analytics" width="100%" />
    </td>
    <td width="50%" align="center">
      <strong>Admin RBAC Console</strong><br />
      <sub>User search, role assignment (User / Moderator / Admin), categories</sub>
      <br /><br />
      <img src="docs/screenshots/admin-console.png" alt="VidPulse Admin Console" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>Playlists &amp; Watch Later</strong><br />
      <sub>Auto-provisioned Watch Later + custom collections</sub>
      <br /><br />
      <img src="docs/screenshots/playlists.png" alt="VidPulse Playlists and Watch Later" width="100%" />
    </td>
    <td width="50%" align="center">
      <strong>Responsive Mobile Experience</strong><br />
      <sub>Zero horizontal overflow, collapsible drawer &amp; mobile search</sub>
      <br /><br />
      <img src="docs/screenshots/mobile-home.png" alt="VidPulse Mobile View" width="260" />
    </td>
  </tr>
</table>

---

## ✨ Key Engineering Highlights

| Capability | Implementation |
|---|---|
| **Feature-First Vertical Slices** | Zero MVC controllers or MediatR overhead — 8 self-contained slices auto-discovered via `IEndpoint` over a single `AppDbContext`. |
| **Adaptive Bitrate HLS (`360p` / `720p`)** | Background `Channel<int>` worker transcodes uploaded videos with **FFmpeg** into `master.m3u8` + `.ts` segments, played via **`hls.js`** with `Auto` / `360p` / `720p` quality switching. |
| **HTTP 206 Byte-Range Streaming** | Smooth seeking and scrubbing for direct MP4/WebM streams without buffering the entire file. |
| **Real-Time SSE Notifications** | `SseNotificationBroker` (`System.Threading.Channels`) + SQL persistence + 30-second single-use tickets push live upload, comment, like, and subscription alerts. |
| **Secure BFF Authentication** | HMAC-SHA512 JWTs + rotating SHA-256-hashed refresh tokens stored in `HttpOnly` cookies via Next.js Route Handlers with single-flight `401` refresh. |
| **Subscriptions, History &amp; Playlists** | Dedicated `/subscriptions` feed, DB-persisted `/history` with resume playback &amp; progress bars, and `/playlists` with auto-created **Watch Later**. |
| **Rate Limiting &amp; Upload Hardening** | Sliding/fixed-window rate limiters (`429` + `Retry-After`) on auth, uploads, and mutations + extension &amp; **magic-byte** signature validation. |
| **Creator Studio &amp; Admin Console** | Upload with live progress bar (Azure Blob SHA-256 dedup / Cloudinary / local fallback), SQL analytics, and RBAC user/category management. |

---

## 🏛️ Architecture

```mermaid
flowchart LR
    Browser["Browser (Next.js 15 / React 19)<br/>Zustand · TanStack Query · hls.js · RHF + Zod"]
    BFF["Next.js BFF Routes<br/>/api/auth/* · /api/proxy/*<br/>(HttpOnly Cookies + Single-Flight Refresh)"]
    API[".NET 10 Minimal API<br/>8 Vertical Feature Slices<br/>(Auth · Videos · Interactions · Channels · History · Playlists · Notifications · Admin)"]
    DB[("SQL Server<br/>AppDbContext")]
    HLS["HlsTranscodingService<br/>FFmpeg 360p / 720p Worker"]
    SSE["SseNotificationBroker<br/>Channel&lt;NotificationDto&gt;"]
    Storage["MediaStorageService<br/>Azure Blob / Cloudinary / Local"]

    Browser -->|"JSON & Uploads"| BFF
    BFF -->|"Bearer JWT"| API
    Browser -->|"Direct SSE (?ticket=) & HLS / HTTP 206 Stream"| API
    API --> DB
    API --> HLS
    API --> SSE
    API --> Storage
```

---

## 📁 Project Structure

The repository is cleanly split into dedicated **`backend/`** and **`frontend/`** directories:

```text
VidePlus/
├── backend/                          # .NET 10 Minimal API (Pure Vertical Slices)
│   ├── VidPulse.slnx                 # Solution file
│   ├── src/VidPulse.Api/
│   │   ├── Common/                   # IEndpoint, Roles, Claims, InputValidation, YouTubeHelper
│   │   ├── Features/                 # 8 Vertical Slices (Admin, Auth, Channels, History, Interactions, Notifications, Playlists, Videos)
│   │   ├── Infrastructure/           # Auth (JWT), Data (EF Core), Notifications (SSE), Storage, Streaming (FFmpeg HLS)
│   │   └── Program.cs
│   └── tests/VidPulse.Tests/         # xUnit Tests (10/10 passing)
├── frontend/                         # Next.js 15 App Router (React 19 + TypeScript + Tailwind + hls.js)
│   ├── e2e/vidpulse.spec.ts          # Playwright E2E Suite (7/7 passing)
│   ├── src/
│   │   ├── app/                      # Pages (/, /watch/[id], /subscriptions, /history, /playlists, /studio, /admin) + BFF /api/*
│   │   ├── components/               # Navbar, VideoCard, WatchClient (hls.js), VideoForm, Providers (SSE)
│   │   ├── lib/                      # api.ts, bff.ts, types.ts
│   │   └── stores/                   # Zustand stores (auth, notifications, ui)
│   ├── .env.example
│   └── package.json
├── docs/                             # Brand SVG banner & live app screenshots
├── dev.ps1                           # One-command launcher (starts Backend :5000 + Frontend :3000)
└── LICENSE                           # MIT License
```

---

## 🚀 Quick Start

### Option A — One Command (Windows PowerShell)

```powershell
.\dev.ps1
```

This launches **Backend API** on `http://localhost:5000` and **Frontend** on `http://localhost:3000` automatically.

### Option B — Manual Setup

#### Prerequisites

- **.NET 10 SDK** (or newer with `DOTNET_ROLL_FORWARD=Major`)
- **Node.js 20+** and **npm**
- **SQL Server** (local instance or Azure SQL)
- **FFmpeg** on `PATH` (for adaptive HLS transcoding of uploaded videos)

#### 1. Start the Backend API

```powershell
# Optional if running on a newer .NET SDK (e.g. .NET 11 RC)
$env:DOTNET_ROLL_FORWARD = "Major"

dotnet run --project backend/src/VidPulse.Api/VidPulse.Api.csproj
```

API listens on `http://localhost:5000` and automatically initializes the database schema and seed data on startup.

#### 2. Start the Next.js Frontend

```powershell
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Frontend runs on `http://localhost:3000`.

### Seeded Demo Accounts

| Role | Email | Password |
|---|---|---|
| **Admin** | `adminexample@gmail.com` | `password123` |
| **Creator (`User`)** | `johan@gmail.com` | `johan123` |
| **Moderator** | `mary@gmail.com` | `Mary@123` |

---

## 📚 API &amp; Database Reference

<details>
<summary><strong>Complete Vertical Slice API Endpoints (8 Slices)</strong></summary>

| Slice | Method &amp; Route | Description |
|---|---|---|
| **Auth** | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `GET /api/auth/me` | JWT + rotating refresh token lifecycle (`auth` rate limit) |
| **Videos &amp; HLS** | `GET /api/videos` · `GET /api/videos/subscriptions` · `GET /api/videos/{id}` · `GET /api/videos/{id}/stream` · `GET /api/videos/{id}/hls-status` · `GET /api/videos/{id}/hls/{fileName}` · `POST/PUT/DELETE /api/videos` · `POST /api/videos/upload` | Feed, subscriptions feed, watch details, HTTP 206 range stream, HLS manifests/segments, CRUD, magic-byte validated media upload |
| **Interactions** | `POST /api/videos/{id}/like` · `POST /api/videos/{id}/comments` · `DELETE /api/comments/{id}` | Likes/dislikes and comments |
| **Channels** | `GET /api/channels/me` · `PUT /api/channels/me` · `GET /api/channels/me/videos` · `GET /api/channels/me/analytics` · `POST /api/channels/{id}/subscribe` | Creator Studio profile, video management, SQL analytics, subscriptions |
| **History** | `GET /api/history` · `POST /api/history/{videoId}` · `DELETE /api/history/{videoId}` · `DELETE /api/history` | DB-persisted watch history &amp; playback resume progress |
| **Playlists** | `GET /api/playlists` · `GET /api/playlists/{id}` · `POST /api/playlists` · `DELETE /api/playlists/{id}` · `POST/DELETE /api/playlists/{id}/videos` · `POST /api/playlists/watch-later/{videoId}` | Watch Later &amp; custom playlist management |
| **Notifications** | `POST /api/notifications/ticket` · `GET /api/notifications/stream` · `GET /api/notifications` · `PATCH /api/notifications/{id}/read` · `PATCH /api/notifications/read-all` | Single-use ticket issuance, SSE stream, and read-state management |
| **Admin** | `GET /api/categories` · `GET /api/admin/users` · `PUT /api/admin/users/{id}/roles` · `DELETE /api/admin/users/{id}` · `POST/PUT/DELETE /api/admin/categories` | Public categories, RBAC role assignment, and category CRUD |

</details>

<details>
<summary><strong>Database Schema (ERD — 10 Tables)</strong></summary>

```mermaid
erDiagram
    AspNetUsers ||--o| Channals : "owns"
    AspNetUsers ||--o{ Subscriptions : "subscribes"
    AspNetUsers ||--o{ Comments : "posts"
    AspNetUsers ||--o{ LikesDislikes : "reacts"
    AspNetUsers ||--o{ RefreshTokens : "holds"
    AspNetUsers ||--o{ Notifications : "receives"
    AspNetUsers ||--o{ WatchHistories : "tracks"
    AspNetUsers ||--o{ Playlists : "creates"

    Channals ||--o{ videos : "publishes"
    Channals ||--o{ Subscriptions : "receives"

    Categories ||--o{ videos : "categorizes"

    videos ||--o{ Comments : "has"
    videos ||--o{ LikesDislikes : "receives"
    videos ||--o{ WatchHistories : "recorded_in"
    videos ||--o{ PlaylistVideos : "saved_in"

    Playlists ||--o{ PlaylistVideos : "contains"
```

</details>

<details>
<summary><strong>Configuration &amp; Environment Variables</strong></summary>

#### Backend (`backend/src/VidPulse.Api/appsettings.json`)

| Key | Description |
|---|---|
| `ConnectionStrings:DefaultConnection` | SQL Server connection string |
| `Jwt:Secret`, `Jwt:Issuer`, `Jwt:Audience`, `Jwt:AccessTokenMinutes`, `Jwt:RefreshTokenDays` | JWT signing and token lifetime settings |
| `Cors:AllowedOrigins` | Allowed frontend origins (e.g. `http://localhost:3000`) |
| `AzureBlobSettings:ServiceUri`, `ConnectionString`, `ThumbnailsContainer`, `VideosContainer` | Optional Azure Blob Storage configuration |
| `CloudinarySettings:CloudName`, `ApiKey`, `ApiSecret` | Optional Cloudinary fallback configuration |
| `KeyVaultUri` | Optional Azure Key Vault URI for production secrets |

#### Frontend (`frontend/.env.local`)

| Variable | Description |
|---|---|
| `API_BASE_URL` | Server-side URL used by Next.js BFF routes (`http://localhost:5000`) |
| `NEXT_PUBLIC_API_URL` | Browser URL used for direct SSE, HLS, and HTTP 206 video range streams (`http://localhost:5000`) |

</details>

---

## 🧪 Testing

| Suite | Command | Coverage |
|---|---|---|
| **Backend (`xUnit`)** | `dotnet test backend/VidPulse.slnx` | **10/10 passing** — Vertical slice isolation, JWT/refresh rotation, SSE broker, magic-byte upload validation, Watch History &amp; Playlists |
| **End-to-End (`Playwright`)** | `cd frontend && npx playwright test --reporter=list` | **7/7 passing** — Auth persistence, Subscriptions feed, DB Watch History, Watch Later &amp; Playlists CRUD, live FFmpeg HLS transcode + `hls.js` quality switch, `429` rate limiting + `400` spoofed upload rejection, mobile `375x812` layout |

---

## 🗺️ Roadmap

- **Valet Key Pattern**: Direct-to-Blob uploads using short-lived SAS tokens with private Azure Blob containers.
- **CI/CD Deployment**: Automated GitHub Actions deployment pipeline to Azure App Service.

---

## 📄 License

Licensed under the [MIT License](LICENSE).
