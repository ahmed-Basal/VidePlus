# Technical Architecture Baseline: VidPulse

- **Spec Reference**: `./spec.md`
- **Data Model**: `./data-model.md`
- **API Contracts**: `./contracts/api-inventory.md`

---

## 1. System Topology ($0/mo Azure Free Tier + GitHub)

```mermaid
flowchart LR
    WebUser["Web Browser"] --> WebApp["Azure App Service F1 (Spain Central)<br/>Next.js 15 Static Export + server.mjs"]
    MobUser["Android APK / Expo Web"] --> Api
    WebApp -->|"HTTPS JSON + Hybrid Auth + SSE"| Api["Azure App Service F1 (Italy North)<br/>.NET 10 Minimal API (8 Vertical Slices)"]
    Api --> Sql[("Azure SQL Serverless Free Offer<br/>vidpulsedb")]
    Api --> Blob[("Azure Blob Storage LRS<br/>stvidpulseas26 (SHA-256 Dedup)")]
    Api --> Kv["Azure Key Vault (Managed Identity)"]
    Api --> Appi["Application Insights (OpenTelemetry)"]
    Api --> Mail["Gmail SMTP / Brevo REST API v3"]
```

---

## 2. Backend Architecture (`backend/src/VidPulse.Api`)

- **Runtime**: `.NET 10.0`, EF Core SQL Server `10.0.9`, ASP.NET Identity (`int` keys).
- **Discovery**: `EndpointDiscoveryExtensions.MapFeatureEndpoints()` scans assembly for `IEndpoint` implementations (`Admin`, `Auth`, `Channels`, `History`, `Interactions`, `Notifications`, `Playlists`, `Videos`).
- **Middleware Order (`Program.cs:199-205`)**:
  `ForwardedHeaders` → `ExceptionHandler` → `HttpsRedirection` → `Cors("Frontend")` → `RateLimiter` → `Authentication` → `Authorization` → `MapFeatureEndpoints`.
- **Single-Node Background Services**:
  - `SseNotificationBroker` (in-memory single-use ticket store + bounded per-user channels, cap 50).
  - `BackgroundEmailService` (bounded `Channel<QueuedNotificationEmail>`, cap 250, `DropOldest`).
  - `HlsTranscodingService` (lazy FFmpeg probe + local `wwwroot/hls/{id}` transcoding worker).

---

## 3. Web Frontend Architecture (`frontend/`)

- **Framework**: Next.js `15.3.3` (`output: "export"`, `trailingSlash: true`), React `19.1.0`, Tailwind CSS `4.1.7`.
- **State**: TanStack Query `5.76.0` (`staleTime: 20s`) + Zustand `5.0.5` (`useAuthStore`, `useNotificationStore`, `useUiStore`).
- **Auth Transport (`src/lib/api.ts`)**: `credentials: "include"` + in-memory/`sessionStorage` Bearer fallback + single-flight `refreshAuthSession()` with `sessionVersion` race protection.
- **Static Host (`frontend/server.mjs`)**: Zero-dependency Node 22 HTTP server with gzip, `/_next/static/` immutable caching, and path rewrites for `/watch/\d+` and `/studio/edit/\d+`.

---

## 4. Mobile App Architecture (`mobile/`)

- **Framework**: Expo SDK `~58.1.1`, React Native `0.88.1`, React `19.3.0`, Expo Router `~58.0.34`, TypeScript `~6.0.3`.
- **State**:
  - **Redux Toolkit + RTK Query (`vidpulseApi.ts`, 43 endpoints)** + `redux-persist` (`AsyncStorage` for `theme`, `apiBaseUrl`, `searchHistory`).
  - **SecureStore** (`expo-secure-store` native / `sessionStorage` web) for JWT access & refresh tokens.
  - **MobX (`watchQueueStore.ts`)** for reactive Up Next play queue (`observer` in `QueueButton`, `QueueModal`, `VideoCard`).
- **Playback**: Singleton `PlayerContext` (`expo-video`) shared between `watch/[id].tsx` and `MiniPlayerBar.tsx`; `WebView`/`iframe` for YouTube URLs.
- **CI/CD**:
  - `.github/workflows/deploy-azure.yml` (Backend xUnit + Azure deploy, Frontend static build + Azure deploy)
  - `.github/workflows/mobile-ci.yml` (Mobile typecheck + Jest)
  - `.github/workflows/deploy-mobile-web.yml` (Expo Web → GitHub Pages)
  - `.github/workflows/build-android-apk.yml` (Gradle Release APK → GitHub Releases)
