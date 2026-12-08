<div align="center">

<img src="docs/assets/vidpulse-banner.svg" alt="VidPulse — Full-Stack Video Streaming Platform" width="100%" />

<h1>VidPulse (VidePlus)</h1>

<p>
  <strong>A production-grade, cross-platform video streaming &amp; creator studio platform (Web + Native Android Mobile) built with .NET 10 Vertical Slices, Next.js 15, and React Native + Expo (Redux Toolkit + RTK Query + MobX) — live 100% at $0/month.</strong>
</p>

<p>
  <a href="https://vidpulse-web-ahmed.azurewebsites.net"><img src="docs/assets/badges/live-demo.svg" alt="Live Demo on Azure ($0/mo)" /></a>
  <a href="https://ahmed-basal.github.io/VidePlus/"><img src="docs/assets/badges/live-mobile.svg" alt="Live Mobile App in Browser" /></a>
  <a href="https://github.com/ahmed-Basal/VidePlus/releases/latest/download/VidPulse-Android.apk"><img src="docs/assets/badges/android-apk.svg" alt="Download Android APK" /></a>
  <a href="https://dotnet.microsoft.com/"><img src="docs/assets/badges/dotnet.svg" alt=".NET 10" /></a>
  <a href="https://nextjs.org/"><img src="docs/assets/badges/nextjs.svg" alt="Next.js 15" /></a>
  <a href="mobile/README.md"><img src="docs/assets/badges/mobile-expo.svg" alt="Mobile Expo + Redux" /></a>
  <a href="https://learn.microsoft.com/ef/core/"><img src="docs/assets/badges/azure-sql.svg" alt="Azure SQL EF Core 10" /></a>
  <a href="#configuring-email-delivery-on-azure-gmail-smtp--free-or-brevo-rest-api-v3"><img src="docs/assets/badges/email.svg" alt="Email Gmail SMTP + Brevo" /></a>
  <a href="https://ffmpeg.org/"><img src="docs/assets/badges/streaming.svg" alt="HLS and HTTP 206" /></a>
  <img src="docs/assets/badges/xunit.svg" alt="15/15 xUnit Tests Passing" />
  <img src="docs/assets/badges/playwright.svg" alt="8/8 Playwright E2E Passing" />
  <a href="LICENSE"><img src="docs/assets/badges/license.svg" alt="MIT License" /></a>
</p>

<p>
  <a href="#live-demo-azure-free-tier">Live Demo</a> •
  <a href="#engineering-challenges--how-they-were-solved">Engineering Challenges</a> •
  <a href="#azure-cloud-deployment-0mo-free-architecture">Azure Deploy ($0/mo)</a> •
  <a href="#product-capabilities-at-a-glance">Capabilities</a> •
  <a href="#visual-tour">Visual Tour</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#quick-start">Local Quick Start</a> •
  <a href="#testing--verification">Testing</a>
</p>

</div>

---

## Live Demo (Azure Free Tier)

VidPulse is deployed end-to-end on **Microsoft Azure** using a **$0/month** free-tier topology (`F1 Free` Linux App Services + `Azure SQL Serverless Free Offer` + `Azure Blob Storage` + `Azure Key Vault` + `Application Insights` + `Brevo REST API v3`):

| Service | Live URL / Resource | Runtime & Tier |
| :--- | :--- | :--- |
| **Web App (Next.js 15 Static Export)** | https://vidpulse-web-ahmed.azurewebsites.net | Azure App Service Linux (`NODE\|22-lts`, **F1 Free**, Spain Central, zero-dependency static server) |
| **Live Mobile App (React Native + Expo + Redux + MobX)** | https://ahmed-basal.github.io/VidePlus/ | **GitHub Pages ($0/mo)** — interactive mobile app preview (Expo Router, Redux Toolkit + RTK Query, MobX Up Next Queue, live SSE &amp; 1-tap Demo Login) |
| **Android Native APK (Standalone Release)** | https://github.com/ahmed-Basal/VidePlus/releases/latest/download/VidPulse-Android.apk | **GitHub Releases ($0/mo)** — signed `VidPulse-Android.apk` built via Gradle (`arm64-v8a` + `armeabi-v7a`) |
| **Backend API (.NET 10 Vertical Slices)** | https://vidpulse-ahmed.azurewebsites.net/health | Azure App Service Linux (`DOTNETCORE\|10.0`, **F1 Free**, Italy North, System Managed Identity) |
| **Database** | `vidpulse-sql-in26` / `vidpulsedb` | Azure SQL Serverless **Free Offer** (`GP_S_Gen5`, AutoPause + automatic schema bootstrap) |
| **Media Storage** | `stvidpulseas26` (`vidpulse-videos`, `vidpulse-thumbnails`) | Azure Blob Storage (`Standard_LRS`, Germany West Central, SHA-256 deduplication) |
| **Secrets & Telemetry** | `kv-vidpulse-as26` · `appi-vidpulse` | Azure Key Vault (RBAC Managed Identity) + Application Insights / OpenTelemetry |
| **Transactional Email** | Brevo REST API v3 (`/v3/smtp/email`) | Welcome + Soft Verification, Password Reset, and background comment/upload alerts |

> **Cold-Start Note:** Because this live demo runs strictly at **$0/month** (`alwaysOn: false` on `F1 Free` + SQL Serverless `AutoPause`), the very first request after an idle period may take **15–35 seconds** while the App Service and Azure SQL resume. Subsequent requests respond immediately.

### Demo Accounts & Passwords (1-Tap Quick-Fill & Quick Login on Web & Mobile)

| Role | Username | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `adminexample@gmail.com` | `password123` | Full RBAC console (`/admin`), user roles, categories CRUD, email delivery test, delete any comment/video, Creator Studio |
| **Creator (`User`)** | `johan` | `johan@gmail.com` | `johan123` | Upload videos to Azure Blob, Studio analytics, comments, playlists, watch history, live SSE notifications |
| **Moderator** | `mary` | `mary@gmail.com` | `Mary@123` | Comment moderation (delete any user's comment) + Creator Studio (blocked from `/admin`) |
| **Guest** | — | *(no login)* | — | Browse Home Feed, search, filter, watch & stream videos (blocked `401` on all mutations & private routes) |

> On both **Web (`/login`)** and **Android Mobile (`Sign In`)**, every demo role card displays its credentials — tap a card to auto-fill email & password, or tap **Quick Login** to sign in with 1 tap.

---

## Engineering Challenges & How They Were Solved

Building and deploying a video streaming platform across local development and a strict **$0/month Azure Student subscription** surfaced seven real-world engineering challenges:

| Engineering Challenge | Root Cause / Risk | Solution Implemented |
| :--- | :--- | :--- |
| **1. Zero-Cost Azure Free Topology & Region Policy** | Azure for Students enforces `sys.regionrestriction` (blocking Azure Static Web Apps regions) while `F1 Free` caps memory at 1 GB RAM and 60 CPU min/day. | Split Backend (`italynorth`) and Frontend (`spaincentral`) onto separate **F1 Free** plans ($0/mo each) so each gets dedicated RAM/CPU. Exported Next.js 15 as a static bundle (`output: "export"`) served by a **~20 MB zero-dependency Node 22 HTTP server** (`frontend/server.mjs`) with gzip, immutable asset caching, and `/watch/:id` SPA rewrites. |
| **2. Cross-Origin Auth Without Breaking Strict Browsers** | Hosting UI (`vidpulse-web-ahmed`) and API (`vidpulse-ahmed`) on separate Azure domains triggers third-party cookie restrictions in Safari/Incognito, while pure `localStorage` tokens are vulnerable. | **Hybrid Secure Auth**: `.NET 10` issues `HttpOnly; Secure; SameSite=None` cookies (`vidpulse_access`, `vidpulse_refresh`) **and** accepts `Authorization: Bearer` tokens via `JwtBearerEvents.OnMessageReceived`. The client stores the short-lived access token in memory with single-flight `401` refresh rotation and automatic session recovery. |
| **3. Zero-JWT Real-Time SSE & `PeriodicTimer` Safety** | Browser `EventSource` cannot send custom `Authorization` headers (risking JWT leaks in query strings), Azure's reverse proxy drops idle streams, and naive `PeriodicTimer` loops throw `InvalidOperationException` on concurrent awaits. | Implemented **30-second single-use opaque tickets** (`POST /api/notifications/ticket` -> `GET /api/notifications/stream?ticket=...`), disabled proxy buffering (`IHttpResponseBodyFeature.DisableBuffering()` + `X-Accel-Buffering: no`), added 20-second `: keepalive` heartbeats, and structured the `Task.WhenAny(readTask, tickTask)` loop to reuse pending tasks cleanly. |
| **4. Adaptive HLS vs. Azure F1 CPU Limits** | Running `libx264` FFmpeg transcoding on Azure `F1 Free` (no system `ffmpeg`, 60 CPU min/day quota) fails or exhausts compute budget immediately. | `HlsTranscodingService` probes `ffmpeg` once on startup via `Lazy<bool>`. When `ffmpeg` is available (local/container/B1+), it transcodes 360p/720p `master.m3u8` + `.ts` segments played with `hls.js`. On Azure `F1 Free`, it cleanly marks `HlsStatus = "Direct"` and streams straight from **Azure Blob Storage** with **HTTP 206 Byte-Range** seeking. |
| **5. Reliable Transactional Emails on Azure (Brevo)** | Outbound SMTP ports (25/587) are frequently throttled or blocked on cloud PaaS plans, and synchronous email calls slow down comment/upload fan-out. | Integrated **Brevo REST API v3** over HTTPS (`443`) using `IHttpClientFactory`, reading `Brevo--ApiKey` from **Azure Key Vault**. Auth flows (Welcome + Soft Email Verification, Forgot/Reset Password) return structured delivery status, while comment & subscriber upload alerts dispatch asynchronously via a bounded `Channel<QueuedNotificationEmail>` background worker (`BackgroundEmailService`). |
| **6. Upload Hardening & Storage Deduplication** | Accepting raw `IFormFile` uploads by extension alone allows executable spoofing (e.g., `.exe` renamed to `.mp4`) and wastes cloud storage on duplicate files. | Enforced **magic-byte signature inspection** (`ftyp`, EBML, PNG/JPEG/WebP headers), 100 MB request limits, **SHA-256 content-hash deduplication** in Azure Blob Storage (`stvidpulseas26`), and partitioned sliding/fixed-window **Rate Limiting** (`429 Too Many Requests` + `Retry-After`) on auth, uploads, and mutations. |
| **7. Atomic Concurrency & Pre-Existing Azure SQL Evolution** | Read-modify-write view increments race under load, and evolving schemas on pre-existing Azure SQL tables breaks naive `EnsureCreated()`. | Used EF Core `ExecuteUpdateAsync` for atomic `Views = Views + 1` updates and idempotent `OBJECT_ID` / `COL_LENGTH` startup schema checks (`DatabaseInitializer.EnsureSchemaAsync`) that safely add new tables/columns without data loss. |

---

## Azure Cloud Deployment ($0/mo Free Architecture)

```mermaid
flowchart LR
    User["Browser / Mobile Client"]

    subgraph Azure["Microsoft Azure — Resource Group: vidpulse-rg ($0/mo)"]
        Web["vidpulse-web-ahmed<br/>App Service Linux F1 (Spain Central)<br/>Next.js 15 Static Export + server.mjs"]
        Api["vidpulse-ahmed<br/>App Service Linux F1 (Italy North)<br/>.NET 10 Vertical Slice Minimal API"]
        Sql[("vidpulse-sql-in26 / vidpulsedb<br/>Azure SQL Serverless Free Offer")]
        Blob[("stvidpulseas26<br/>Azure Blob Storage (Videos & Thumbnails)")]
        Kv["kv-vidpulse-as26<br/>Azure Key Vault (RBAC Managed Identity)"]
        Appi["appi-vidpulse<br/>Application Insights (OpenTelemetry)"]
    end

    Brevo["Brevo REST API v3<br/>Transactional & Alert Emails"]

    User -->|"HTTPS Static UI"| Web
    User -->|"HTTPS JSON, Uploads & Hybrid Auth"| Api
    User -->|"Live SSE (?ticket=) & HTTP 206 Stream"| Api
    Api -->|"EF Core 10 (Retry Policy)"| Sql
    Api -->|"Managed Identity / SHA-256 Dedup"| Blob
    Api -->|"DefaultAzureCredential"| Kv
    Api -->|"OpenTelemetry Traces"| Appi
    Api -->|"HTTPS POST /v3/smtp/email"| Brevo
```

### Automated CI/CD (GitHub Actions)

Every push to `master` runs [`.github/workflows/deploy-azure.yml`](.github/workflows/deploy-azure.yml) with two parallel jobs:
1. **`deploy-backend`**: Restores .NET 10, runs all **13 xUnit tests**, publishes `VidPulse.Api`, and deploys to `vidpulse-ahmed`.
2. **`deploy-frontend`**: Installs Node 22 dependencies, exports the static Next.js 15 build (`NEXT_PUBLIC_API_URL=https://vidpulse-ahmed.azurewebsites.net`), bundles `server.mjs` + `out/`, and deploys to `vidpulse-web-ahmed`.

### Configuring Email Delivery on Azure (Gmail SMTP — Free, or Brevo REST API v3)

#### Option 1 — Gmail SMTP with Google App Password (Recommended & Free)
Enable **2-Step Verification** on your Google Account, create a 16-character **App Password** (`Google Account → Security → App passwords`), then store it securely in **Azure Key Vault** (never in git):

```powershell
az keyvault secret set --vault-name kv-vidpulse-as26 --name "GmailSmtp--AppPassword" --value "<YOUR_16_CHAR_GMAIL_APP_PASSWORD>"
az webapp config appsettings set --name vidpulse-ahmed --resource-group vidpulse-rg --settings GmailSmtp__Username="<YOUR_GMAIL@gmail.com>" GmailSmtp__SenderEmail="<YOUR_GMAIL@gmail.com>" GmailSmtp__SenderName="VidPulse"
az webapp restart --name vidpulse-ahmed --resource-group vidpulse-rg
```

#### Option 2 — Brevo REST API v3 (Automatic Fallback if Gmail SMTP is not set)

```powershell
az keyvault secret set --vault-name kv-vidpulse-as26 --name "Brevo--ApiKey" --value "<YOUR_BREVO_V3_API_KEY>"
az webapp config appsettings set --name vidpulse-ahmed --resource-group vidpulse-rg --settings Brevo__SenderEmail="<YOUR_VERIFIED_SENDER_EMAIL>" Brevo__SenderName="VidPulse"
az webapp restart --name vidpulse-ahmed --resource-group vidpulse-rg
```

Verify live delivery with an Admin token via `POST /api/admin/email/test` (`{"toEmail":"you@example.com"}`) or inspect `GET /health` (`"emailProvider": "GmailSMTP"`, `"emailConfigured": true`).

---

## Product Capabilities at a Glance

| Capability | Implementation |
| :--- | :--- |
| **Feature-First Vertical Slices** | Zero MVC controllers or MediatR overhead — 8 self-contained slices auto-discovered via `IEndpoint` over a single `AppDbContext`. |
| **Adaptive HLS & HTTP 206 Streaming** | FFmpeg `360p`/`720p` adaptive HLS (`hls.js`) when FFmpeg is present; seamless HTTP 206 byte-range seeking directly from Azure Blob Storage on Azure Free F1. |
| **Real-Time SSE Notifications** | `SseNotificationBroker` (`System.Threading.Channels`) + SQL persistence + 30s single-use tickets + 20s keepalives push live upload, comment, like, and subscription alerts. |
| **Brevo Email Workflows** | Branded dark-themed HTML templates for Welcome + Soft Email Verification (with resend banner), Forgot/Reset Password, new comment alerts, and subscriber upload alerts. |
| **Subscriptions, History & Playlists** | Dedicated `/subscriptions` feed, DB-persisted `/history` with playback resume & progress bars, and `/playlists` with auto-created **Watch Later**. |
| **Creator Studio & Admin RBAC** | Upload with live XHR progress bar, channel analytics (SQL aggregations), video editing/deletion, and Admin RBAC console for user roles & categories. |

---

## Visual Tour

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

### Mobile Native App Visual Tour (React Native + Expo + Redux Toolkit)

Try it live right now in your browser or install on Android: [**Open Live Mobile Demo**](https://ahmed-basal.github.io/VidePlus/) • [**Download VidPulse-Android.apk**](https://github.com/ahmed-Basal/VidePlus/releases/latest/download/VidPulse-Android.apk)

<table>
  <tr>
    <td width="25%" align="center">
      <strong>Home Feed &amp; Mini-Player</strong><br />
      <sub>Redux RTK Query feed, live SSE bell &amp; docked Mini-Player</sub>
      <br /><br />
      <img src="docs/screenshots/mobile-app-home.png" alt="VidPulse Mobile Home Feed" width="210" />
    </td>
    <td width="25%" align="center">
      <strong>1-Tap Demo Sign In</strong><br />
      <sub>Auto-fill &amp; Quick Login for Admin, Creator &amp; Moderator</sub>
      <br /><br />
      <img src="docs/screenshots/mobile-app-login.png" alt="VidPulse Mobile Demo Quick-Fill Login" width="210" />
    </td>
    <td width="25%" align="center">
      <strong>Native Watch Player</strong><br />
      <sub>expo-video HLS/HTTP 206, ±10s seek, speed &amp; optimistic likes</sub>
      <br /><br />
      <img src="docs/screenshots/mobile-app-watch.png" alt="VidPulse Mobile Watch Player" width="210" />
    </td>
    <td width="25%" align="center">
      <strong>Creator Studio</strong><br />
      <sub>Live SQL analytics, video management &amp; gallery upload</sub>
      <br /><br />
      <img src="docs/screenshots/mobile-app-studio.png" alt="VidPulse Mobile Creator Studio" width="210" />
    </td>
  </tr>
</table>

---

## Role-Based Access Matrix

| Action / Route | Guest | User / Creator | Moderator | Admin |
| :--- | :---: | :---: | :---: | :---: |
| Browse Home Feed, Search, Watch &amp; Stream Videos | ✅ | ✅ | ✅ | ✅ |
| Register, Soft Email Verification &amp; Password Reset | ✅ | ✅ | ✅ | ✅ |
| Like, Comment, Subscribe, History &amp; Playlists | ❌ | ✅ | ✅ | ✅ |
| Real-Time SSE Notifications &amp; Brevo Alert Emails | ❌ | ✅ | ✅ | ✅ |
| Creator Studio (Upload to Azure Blob, Edit/Delete Own Videos, Analytics) | ❌ | ✅ | ✅ | ✅ |
| Delete Any User's Comment | ❌ | Own / Own Video | ✅ | ✅ |
| Admin Console (`/admin`, User Roles, Categories, Test Email) | ❌ | ❌ | ❌ | ✅ |

---

## Architecture

### Project Structure

```text
VidePlus/
├── .github/workflows/
│   └── deploy-azure.yml              # Parallel CI/CD: xUnit + Backend API + Next.js 15 Frontend to Azure
├── backend/                          # .NET 10 Minimal API (Pure Vertical Slices)
│   ├── VidPulse.slnx                 # Solution file
│   ├── src/VidPulse.Api/
│   │   ├── Common/                   # IEndpoint, Roles, Claims, InputValidation, YouTubeHelper
│   │   ├── Features/                 # 8 Vertical Slices (Admin, Auth, Channels, History, Interactions, Notifications, Playlists, Videos)
│   │   ├── Infrastructure/           # Auth (JWT), Data (EF Core), Email (Brevo v3 + Queue), Notifications (SSE), Storage (Azure Blob), Streaming (FFmpeg HLS)
│   │   └── Program.cs
│   └── tests/VidPulse.Tests/         # xUnit Tests (13/13 passing)
├── frontend/                         # Next.js 15 (React 19 + TypeScript + Tailwind + hls.js)
│   ├── e2e/vidpulse.spec.ts          # Playwright E2E Suite (7/7 passing — local & live Azure)
│   ├── public/staticwebapp.config.json
│   ├── server.mjs                    # Zero-dependency Node 22 static server for Azure App Service Free
│   ├── src/
│   │   ├── app/                      # Static pages (/, /watch, /subscriptions, /history, /playlists, /studio, /admin, /login, /register, /forgot-password, /reset-password, /verify-email)
│   │   ├── components/               # Navbar, EmailVerificationBanner, VideoCard, WatchClient (hls.js), VideoForm, Providers (SSE)
│   │   ├── lib/                      # api.ts (Hybrid Auth + Single-Flight Refresh), types.ts
│   │   └── stores/                   # Zustand stores (auth, notifications, ui)
│   ├── .env.example
│   └── package.json
├── mobile/                           # React Native + Expo SDK 58 (Expo Router + Redux Toolkit + RTK Query + MobX)
│   ├── app/                          # Expo Router tabs & stack screens (Home, Subscriptions, Studio, Library, Watch, History, Playlists, Admin, Auth)
│   ├── src/
│   │   ├── store/                    # Redux Toolkit slices (auth, player, notifications, ui) & vidpulseApi (RTK Query + single-flight refresh)
│   │   ├── mobx/                     # MobX reactive WatchQueueStore (makeAutoObservable + computed Up Next Play Queue)
│   │   ├── components/               # PlayerContext (expo-video), MiniPlayerBar, QueueModal (observer), SseManager (react-native-sse), VideoCard, VideoForm
│   │   ├── lib/                      # secureStorage, uploadMedia (XHR progress), format, errors
│   │   └── theme/                    # Dark/Light design tokens & useTheme hook
│   ├── __tests__/                    # Jest unit & live backend integration tests
│   └── README.md
├── docs/                             # Brand SVG banner & live app screenshots
├── dev.ps1                           # One-command local launcher (Backend :5000 + Frontend :3000)
└── LICENSE                           # MIT License
```

<details>
<summary><strong>Complete Vertical Slice API Endpoints (8 Slices)</strong></summary>

| Slice | Method &amp; Route | Description |
| :--- | :--- | :--- |
| **Auth &amp; Email** | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `GET /api/auth/me` · `POST /api/auth/verify-email` · `POST /api/auth/resend-verification` · `POST /api/auth/forgot-password` · `POST /api/auth/reset-password` | Hybrid Cookie + JWT lifecycle, rotating refresh tokens, Brevo verification &amp; password reset (`auth` rate limit) |
| **Videos &amp; Streaming** | `GET /api/videos` · `GET /api/videos/subscriptions` · `GET /api/videos/{id}` · `GET /api/videos/{id}/stream` · `GET /api/videos/{id}/hls-status` · `GET /api/videos/{id}/hls/{fileName}` · `POST/PUT/DELETE /api/videos` · `POST /api/videos/upload` | Feed, subscriptions feed, watch details, HTTP 206 byte-range stream, HLS manifests/segments, CRUD, magic-byte validated Azure Blob upload |
| **Interactions** | `POST /api/videos/{id}/like` · `POST /api/videos/{id}/comments` · `DELETE /api/comments/{id}` | Likes/dislikes and comments (triggers SSE + Brevo comment alert email) |
| **Channels** | `GET /api/channels/me` · `PUT /api/channels/me` · `GET /api/channels/me/videos` · `GET /api/channels/me/analytics` · `POST /api/channels/{id}/subscribe` | Creator Studio profile, video management, SQL analytics, subscriptions |
| **History** | `GET /api/history` · `POST /api/history/{videoId}` · `DELETE /api/history/{videoId}` · `DELETE /api/history` | DB-persisted watch history &amp; playback resume progress |
| **Playlists** | `GET /api/playlists` · `GET /api/playlists/{id}` · `POST /api/playlists` · `DELETE /api/playlists/{id}` · `POST/DELETE /api/playlists/{id}/videos` · `POST /api/playlists/watch-later/{videoId}` | Watch Later &amp; custom playlist management |
| **Notifications (SSE)** | `POST /api/notifications/ticket` · `GET /api/notifications/stream` · `GET /api/notifications` · `PATCH /api/notifications/{id}/read` · `PATCH /api/notifications/read-all` | Single-use ticket issuance, live SSE stream, and read-state management |
| **Admin** | `GET /api/categories` · `GET /api/admin/users` · `PUT /api/admin/users/{id}/roles` · `DELETE /api/admin/users/{id}` · `POST/PUT/DELETE /api/admin/categories` · `POST /api/admin/email/test` | Public categories, RBAC role assignment, category CRUD, and live Brevo test email |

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

#### Backend (`backend/src/VidPulse.Api/appsettings.json` / Azure Key Vault)

| Key | Description |
| :--- | :--- |
| `ConnectionStrings:DefaultConnection` | SQL Server / Azure SQL connection string |
| `KeyVaultUri` | Azure Key Vault URI (loads `ConnectionStrings--DefaultConnection`, `Jwt--Secret`, `AzureBlobSettings--ConnectionString`, `Brevo--ApiKey`) |
| `Jwt:Secret`, `Issuer`, `Audience`, `AccessTokenMinutes`, `RefreshTokenDays` | HMAC-SHA512 JWT signing and rotating refresh token lifetimes |
| `Frontend:BaseUrl` | Frontend origin used in Brevo verification/reset links and CORS |
| `Cors:AllowedOrigins` | Allowed frontend origins with credentials enabled |
| `Brevo:ApiKey`, `SenderEmail`, `SenderName`, `ApiBaseUrl` | Brevo REST API v3 configuration (falls back cleanly to `DryRun` logging if `ApiKey` is empty) |
| `AzureBlobSettings:ServiceUri`, `ConnectionString`, `ThumbnailsContainer`, `VideosContainer` | Azure Blob Storage configuration (Managed Identity or connection string) |
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | Azure Monitor / OpenTelemetry distributed tracing |

#### Frontend (`frontend/.env.local`)

| Variable | Description |
| :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Backend API base URL (`http://localhost:5000` locally or `https://vidpulse-ahmed.azurewebsites.net` in production) |

</details>

---

## Quick Start

### Option A — One Command (Windows PowerShell)

```powershell
.\dev.ps1
```

Starts **Backend API** on `http://localhost:5000` and **Frontend** on `http://localhost:3000`.

### Option B — Manual Setup

#### Prerequisites
- **.NET 10 SDK** (or newer with `DOTNET_ROLL_FORWARD=Major`)
- **Node.js 20+** and **npm**
- **SQL Server** (local instance or Azure SQL)
- **FFmpeg** on `PATH` *(optional — enables local 360p/720p adaptive HLS; falls back to HTTP 206 direct streaming when absent)*

#### 1. Start the Backend API

```powershell
$env:DOTNET_ROLL_FORWARD = "Major"
dotnet run --project backend/src/VidPulse.Api/VidPulse.Api.csproj
```

#### 2. Start the Frontend

```powershell
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

#### 3. Start the Mobile Native App (Expo Go)

```powershell
cd mobile
npm install --legacy-peer-deps
npm start
```

Scan the QR code with **Expo Go** on Android or iOS. Powered by **Redux Toolkit + RTK Query + Redux Persist + Expo SecureStore**, with a floating YouTube-style **Mini-Player**, real-time **SSE** notifications, and a runtime **Backend Server Switcher** (Live Azure or Local `:5000`) in **Library & Settings**.

---

## Testing & Verification

| Suite | Command | Coverage |
| :--- | :--- | :--- |
| **Backend (`xUnit`)** | `dotnet test backend/VidPulse.slnx -c Release` | **15/15 passing** — Vertical slice architecture enforcement, HMAC-SHA512 JWTs, single-use SSE tickets &amp; live push, Gmail SMTP + Brevo REST API v3 email dispatch &amp; DI resolution, `NotificationDto` formatting, magic-byte upload validation, Watch History &amp; Playlists |
| **End-to-End (`Playwright` — Local)** | `cd frontend && npx playwright test` | **8/8 passing** — Hybrid auth persistence, live SSE indicator, Subscriptions feed, DB Watch History, Watch Later &amp; Playlists CRUD, video upload + streaming, `429` rate limiting + `400` spoofed upload + Forgot Password UI, mobile `375x812` layout, and **full 4-Role RBAC matrix (Guest, Creator, Moderator, Admin)** |
| **End-to-End (`Playwright` — Live Azure)** | `cd frontend && $env:E2E_BASE_URL="https://vidpulse-web-ahmed.azurewebsites.net"; $env:E2E_API_URL="https://vidpulse-ahmed.azurewebsites.net"; npx playwright test` | Runs the full 8-test Playwright suite directly against the live Azure production deployment |

---

## License

This project is licensed under the [MIT License](LICENSE).
