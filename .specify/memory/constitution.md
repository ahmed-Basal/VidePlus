# VidPulse Project Constitution

> Governing architectural principles, non-negotiable engineering rules, and verification gates for **VidPulse (VidePlus)** across Backend (`.NET 10`), Web (`Next.js 15`), Mobile (`React Native + Expo`), and Cloud (`Azure $0/mo Free Tier`).
> Every specification (`spec.md`), implementation plan (`plan.md`), and task list (`tasks.md`) MUST pass a **Constitution Check** against these articles before implementation begins.

---

## Article I — Platform & Zero-Cost Cloud Topology

1. **$0/Month Cloud Compatibility**: All production features MUST remain runnable within the Azure Free Tier topology (`App Service Linux F1` — 1 GB RAM / 60 CPU min/day per plan, `Azure SQL Serverless Free Offer` with AutoPause, `Azure Blob Storage Standard_LRS`, `Azure Key Vault`, `GitHub Pages`, `GitHub Releases`).
2. **Graceful Degradation Under Compute Limits**: Heavy CPU features (e.g., FFmpeg HLS transcoding, thumbnail extraction) MUST probe host capabilities lazily and fall back cleanly (e.g., `HlsStatus = "Direct"` + HTTP 206 Byte-Range streaming) without crashing on `F1 Free`.
3. **Cold-Start Resilience**: Clients (Web & Mobile) MUST tolerate 15–35s cold starts on idle Azure F1 + SQL Serverless instances via retry policies, non-blocking loading skeletons, and user-facing cold-start indicators.

---

## Article II — Backend Architecture (`.NET 10` Vertical Slices)

1. **Pure Vertical Slice Architecture (VSA)**:
   - Zero MVC controllers (`ControllerBase` subclasses are forbidden and enforced by `ArchitectureTests`).
   - Zero MediatR indirection; every feature slice lives under `backend/src/VidPulse.Api/Features/<Slice>/` and implements `IEndpoint` (`static abstract void Map(IEndpointRouteBuilder app)`).
   - Shared cross-cutting infrastructure lives under `Infrastructure/` and `Common/`.
2. **Database Evolution & Integrity**:
   - All schema changes MUST preserve backwards compatibility with existing Azure SQL data (`Channals`, `videos`, `AspNetUsers`, etc. legacy names MUST NOT be destructively dropped without a zero-downtime migration plan).
   - New features MUST adopt **EF Core Migrations** (or strictly synchronized schema scripts with matching FKs and indexes between `AppDbContext` and deployment scripts — zero schema drift).
   - Every high-frequency lookup column (`VideoId`, `CreatedAt`, `Views`, `ExpiresAtUtc`, `ChannelId`, `Status`) MUST have explicit indexes defined in `AppDbContext`.
   - Write operations with multi-table deletes or uniqueness invariants MUST run inside explicit transactions and enforce DB-level unique constraints (never rely solely on check-then-insert).
3. **Atomic Concurrency**: Counter increments (`Views = Views + 1`), token revocations, and upserts MUST be atomic (`ExecuteUpdateAsync`, unique constraints, or optimistic concurrency tokens) to eliminate race conditions.

---

## Article III — Security, Auth & Abuse Prevention

1. **Hybrid Authentication Contract**:
   - Auth MUST support both `HttpOnly; Secure; SameSite=None` cookies (for Web) and `Authorization: Bearer` JWTs (for Mobile & cross-origin fallback), signed with `HMAC-SHA512`.
   - Refresh tokens MUST be stored as SHA-256 hashes, rotated single-use, protected against concurrent replay (reuse detection revokes the token family), and bounded by periodic cleanup.
2. **Zero-JWT Query Strings**: Real-time SSE streams MUST authenticate via short-lived (30s) single-use opaque tickets (`POST /api/notifications/ticket`), never raw JWTs in URLs.
3. **Defense-in-Depth Input & Upload Hardening**:
   - Every mutation endpoint (including auth refresh, likes, comments, subscriptions, notifications, admin, and reporting) MUST have an explicit rate-limiting policy.
   - `ForwardedHeaders` MUST NOT blindly trust arbitrary client `X-Forwarded-For` headers outside trusted proxy boundaries.
   - All file uploads MUST enforce size caps, extension allowlists, **magic-byte signature inspection**, and SHA-256 content-hash deduplication.
   - All user-supplied URLs MUST reject `javascript:`, `data:`, and private/internal redirects (no open redirects in `/stream` or auth `Origin` fallbacks).
   - All text inputs MUST enforce explicit server-side max lengths matching DB constraints.
4. **Secrets & Production Hygiene**:
   - Production secrets MUST come from Azure Key Vault or CI/CD secrets — never committed to git.
   - Demo seed accounts (`password123`) and 1-tap demo quick-login cards MUST be strictly gated behind an explicit non-production / demo configuration flag.

---

## Article IV — Web Frontend (`Next.js 15` Static Export)

1. **Static Export Compatibility**: The Web app MUST remain compatible with `output: "export"` + `frontend/server.mjs` (zero Node SSR dependency on Azure App Service F1). Dynamic routes (`/watch/:id`, `/studio/edit/:id`, `/channel/:id`, `/playlist/:id`) MUST support both `?id=` query parameters and clean path rewrites without hydration flashes.
2. **State Separation**:
   - Server state MUST use `@tanstack/react-query` with deterministic cache invalidation on every create/update/delete mutation.
   - Client/UI/Auth/Notification state MUST use `Zustand` with single-flight `401` refresh (`api.ts`) and epoch/version race guards.
3. **Resilience, UX & Accessibility**:
   - Every React Query screen MUST handle loading, empty, and error (`isError`) states cleanly.
   - Every destructive action MUST require an accessible confirmation dialog (never silent deletes or `window.confirm` in new code).
   - Every interactive icon button, form control, tab list, and modal MUST meet WCAG 2.1 AA semantics (`aria-label`, `htmlFor`, `role="dialog"`, `Escape` to close, focus management).
   - Every responsive breakpoint (`375px` mobile, `768px` tablet, `1024px` laptop, `1440px` desktop) MUST expose full navigation with zero dead zones and zero horizontal overflow.

---

## Article V — Mobile App (`React Native + Expo`)

1. **Cross-Platform Fidelity (Android Native + iOS + Expo Web Demo)**:
   - Shared state MUST follow the established split: **Redux Toolkit + RTK Query** (API cache, auth, player, notifications, persisted UI) + **MobX** (`WatchQueueStore` reactive play queue).
   - Every feature MUST degrade gracefully on **Expo Web** (`Platform.OS === 'web'`) — destructive confirmations MUST NOT rely solely on multi-button `Alert.alert`, and uploads MUST send proper `Blob`/`File` objects on Web.
2. **Native First-Class Media Experience**:
   - Video playback (`expo-video`) MUST keep a single shared player instance across Watch Screen and Mini-Player without audio duplication.
   - Switching runtime backend environments MUST atomically clear auth tokens, RTK Query cache, and MobX queue state.
3. **Zero Dead Dependencies & Consistent Parity**:
   - Unused native libraries MUST be removed to keep Gradle APK build times and binary size lean.
   - Release Android APKs MUST be signed with a persistent secret keystore (never ephemeral keys) and scope cleartext traffic strictly to local/emulator dev hosts.

---

## Article VI — Cross-Platform Feature Parity

1. **API-First Contract**: Every new product capability MUST be designed API-first in `backend/` with shared DTO contracts reflected in `frontend/src/lib/types.ts` and `mobile/src/types/api.ts`.
2. **Parity Requirement**: Core user journeys (Watch, Interact, Search, Channels, Playlists, History, Studio, Moderation, Admin) MUST achieve functional parity across Web and Mobile unless explicitly marked platform-specific (e.g., native background audio/offline downloads on Mobile; keyboard shortcuts/Theater mode on Web).

---

## Article VII — Testing, CI/CD & Documentation Gates

1. **Mandatory Automated Gates**:
   - **Backend (`xUnit`)**: Architecture rules + unit tests + `WebApplicationFactory` HTTP integration tests for every new slice/endpoint.
   - **Web (`Playwright`)**: E2E regression tests covering auth, RBAC, core flows, and responsive viewports — wired into GitHub Actions CI.
   - **Mobile (`Jest`)**: Unit tests for slices, baseQuery, MobX, and new business logic + `npm run typecheck` + ESLint.
2. **CI Hygiene**: Pull requests MUST run backend tests, frontend lint/build, and mobile typecheck/tests with path-filtered deployment jobs so unrelated docs/mobile edits do not redeploy Azure unnecessarily.
3. **Single Source of Truth**: Test counts, routes, and workflows documented in `README.md`, `mobile/README.md`, `mobile/AGENTS.md`, and `.specify/` MUST match the actual repository state.
