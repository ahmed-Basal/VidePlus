# VidPulse

A full-stack video streaming, Creator Studio, and real-time notification platform built with **.NET 10 Minimal API Vertical Slices** and **Next.js 15 App Router**.

---

## Features

- **Pure Feature-First Vertical Slices**: Zero MVC controllers or MediatR boilerplate — each feature owns its endpoints, DTOs, validation, and EF Core queries in a single file, auto-discovered via `IEndpoint` over a single `AppDbContext`.
- **Real-Time SSE Notifications**: Live notifications powered by Server-Sent Events (`System.Threading.Channels`), SQL persistence, and 30-second single-use stream tickets.
- **Secure BFF Authentication**: HMAC-SHA512 JWT access tokens paired with rotating SHA-256-hashed refresh tokens stored in `HttpOnly` cookies via Next.js Route Handlers with single-flight `401` refresh.
- **Video Streaming & Playback**: HTTP `206` byte-range streaming for uploaded videos, YouTube URL embedding, resume playback (`localStorage`), theater mode, and playback speed controls (`0.75x`–`2x`).
- **Creator Studio**: Video upload with live progress bar (Azure Blob Storage with SHA-256 deduplication, Cloudinary fallback, or local disk fallback), channel profile management, and real SQL analytics.
- **Admin Console**: User search, RBAC role assignment (`User`, `Moderator`, `Admin`), and category CRUD.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser (Next.js 15 / React 19)<br/>Zustand · TanStack Query · RHF + Zod"]
    BFF["Next.js BFF Routes<br/>/api/auth/* · /api/proxy/*<br/>(HttpOnly Cookies + Single-Flight Refresh)"]
    API[".NET 10 Minimal API<br/>Vertical Feature Slices<br/>(Auth · Videos · Interactions · Channels · Notifications · Admin)"]
    DB[("SQL Server<br/>AppDbContext")]
    SSE["SseNotificationBroker<br/>Channel&lt;NotificationDto&gt;"]
    Storage["MediaStorageService<br/>Azure Blob / Cloudinary / Local"]

    Browser -->|"JSON & Uploads"| BFF
    BFF -->|"Bearer JWT"| API
    Browser -->|"Direct SSE (?ticket=) & HTTP 206 Stream"| API
    API --> DB
    API --> SSE
    API --> Storage
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Backend** | .NET 10, ASP.NET Core Minimal APIs, Entity Framework Core 10, ASP.NET Core Identity, JWT (`HMAC-SHA512`) |
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Zustand 5, TanStack Query 5, React Hook Form + Zod |
| **Database** | SQL Server (`Microsoft.EntityFrameworkCore.SqlServer`) |
| **Media Storage** | Azure Blob Storage (SHA-256 deduplication), Cloudinary, or local `wwwroot/uploads` fallback |
| **Testing** | xUnit (`VidPulse.Tests`) |

---

## Project Structure

```text
VidPulse.slnx
├── src/
│   └── VidPulse.Api/
│       ├── Common/                 # IEndpoint, Roles, ClaimsExtensions, YouTubeHelper
│       ├── Features/
│       │   ├── Admin/              # AdminEndpoints.cs
│       │   ├── Auth/               # AuthEndpoints.cs
│       │   ├── Channels/           # ChannelEndpoints.cs
│       │   ├── Interactions/       # InteractionEndpoints.cs
│       │   ├── Notifications/      # NotificationEndpoints.cs
│       │   └── Videos/             # VideoEndpoints.cs
│       ├── Infrastructure/
│       │   ├── Auth/               # JwtTokenService.cs
│       │   ├── Data/               # Entities.cs, AppDbContext.cs, DatabaseInitializer.cs
│       │   ├── Notifications/      # SseNotificationBroker.cs
│       │   └── Storage/            # MediaStorageService.cs
│       ├── Properties/             # launchSettings.json (port 5000)
│       ├── appsettings.json
│       └── Program.cs
├── tests/
│   └── VidPulse.Tests/             # Architecture, Auth/SSE, and Slice tests
└── web/
    └── src/
        ├── app/                    # App Router pages & BFF API routes (/api/auth/*, /api/proxy/*)
        ├── components/             # Navbar, VideoCard, WatchClient, VideoForm, Providers, Toasts
        ├── lib/                    # api.ts, bff.ts, types.ts
        └── stores/                 # Zustand stores (auth, notifications, ui)
```

---

## API Endpoints

| Slice | Method & Route | Description |
|---|---|---|
| **Auth** | `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/refresh` · `POST /api/auth/logout` · `GET /api/auth/me` | JWT + rotating refresh token lifecycle |
| **Videos** | `GET /api/videos` · `GET /api/videos/{id}` · `GET /api/videos/{id}/stream` · `POST /api/videos` · `PUT /api/videos/{id}` · `DELETE /api/videos/{id}` · `POST /api/videos/upload` | Feed, watch details, HTTP 206 range stream, CRUD, media upload |
| **Interactions** | `POST /api/videos/{id}/like` · `POST /api/videos/{id}/comments` · `DELETE /api/comments/{id}` | Likes/dislikes and comments |
| **Channels** | `GET /api/channels/me` · `PUT /api/channels/me` · `GET /api/channels/me/videos` · `GET /api/channels/me/analytics` · `POST /api/channels/{id}/subscribe` | Creator Studio profile, video management, SQL analytics, subscriptions |
| **Notifications** | `POST /api/notifications/ticket` · `GET /api/notifications/stream` · `GET /api/notifications` · `PATCH /api/notifications/{id}/read` · `PATCH /api/notifications/read-all` | Single-use ticket issuance, SSE stream, and read-state management |
| **Categories** | `GET /api/categories` | Public category list with video counts |
| **Admin** | `GET /api/admin/users` · `PUT /api/admin/users/{id}/roles` · `DELETE /api/admin/users/{id}` · `POST/PUT/DELETE /api/admin/categories` | Role assignment and category administration |

---

## Database Schema

```mermaid
erDiagram
    AspNetUsers ||--o| Channals : "owns"
    AspNetUsers ||--o{ Subscriptions : "subscribes"
    AspNetUsers ||--o{ Comments : "posts"
    AspNetUsers ||--o{ LikesDislikes : "reacts"
    AspNetUsers ||--o{ RefreshTokens : "holds"
    AspNetUsers ||--o{ Notifications : "receives"

    Channals ||--o{ videos : "publishes"
    Channals ||--o{ Subscriptions : "receives"

    Categories ||--o{ videos : "categorizes"

    videos ||--o{ Comments : "has"
    videos ||--o{ LikesDislikes : "receives"
```

---

## Quick Start (Local Development)

### Prerequisites

- **.NET 10 SDK** (or newer with `DOTNET_ROLL_FORWARD=Major`)
- **Node.js 20+** and **npm**
- **SQL Server** (local instance or Azure SQL)

### 1. Start the Backend API

```powershell
# Optional if running on a newer .NET SDK (e.g. .NET 11 RC)
$env:DOTNET_ROLL_FORWARD = "Major"

dotnet run --project src/VidPulse.Api/VidPulse.Api.csproj
```

API listens on `http://localhost:5000` and automatically initializes the database schema and seed data on startup.

### 2. Start the Next.js Frontend

Create `web/.env.local`:

```env
API_BASE_URL=http://localhost:5000
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Install dependencies and run the dev server:

```powershell
cd web
npm install
npm run dev
```

Frontend runs on `http://localhost:3000`.

### 3. Run Tests

```powershell
dotnet test VidPulse.slnx
```

### Seeded Local Accounts

| Role | Email | Password |
|---|---|---|
| **Admin** | `adminexample@gmail.com` | `password123` |
| **Creator (`User`)** | `johan@gmail.com` | `johan123` |
| **Moderator** | `mary@gmail.com` | `Mary@123` |

---

## Configuration

### Backend (`src/VidPulse.Api/appsettings.json`)

| Key | Description |
|---|---|
| `ConnectionStrings:DefaultConnection` | SQL Server connection string |
| `Jwt:Secret`, `Jwt:Issuer`, `Jwt:Audience`, `Jwt:AccessTokenMinutes`, `Jwt:RefreshTokenDays` | JWT signing and token lifetime settings |
| `Cors:AllowedOrigins` | Allowed frontend origins (e.g. `http://localhost:3000`) |
| `AzureBlobSettings:ServiceUri`, `ConnectionString`, `ThumbnailsContainer`, `VideosContainer` | Optional Azure Blob Storage configuration |
| `CloudinarySettings:CloudName`, `ApiKey`, `ApiSecret` | Optional Cloudinary fallback configuration |
| `KeyVaultUri` | Optional Azure Key Vault URI for production secrets |

### Frontend (`web/.env.local`)

| Variable | Description |
|---|---|
| `API_BASE_URL` | Server-side URL used by Next.js BFF routes (`http://localhost:5000`) |
| `NEXT_PUBLIC_API_URL` | Browser URL used for direct SSE and HTTP 206 video range streams (`http://localhost:5000`) |

---

## Roadmap (Planned)

- **Valet Key Pattern**: Direct-to-Blob uploads using short-lived SAS tokens with private Azure Blob containers.
- **CI/CD Deployment**: Automated GitHub Actions deployment pipeline to Azure App Service.
