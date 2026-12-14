# Technical Implementation Plan: [FEATURE NAME]

- **Spec Reference**: `./spec.md`
- **Status**: `Draft | Ready | Approved`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS / NEEDS MITIGATION | |
| Art. II — .NET 10 Vertical Slices & DB | PASS / NEEDS MITIGATION | |
| Art. III — Security, Auth & Rate Limits | PASS / NEEDS MITIGATION | |
| Art. IV — Next.js 15 Static Export & a11y | PASS / NEEDS MITIGATION | |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS / NEEDS MITIGATION | |
| Art. VI — Cross-Platform Parity | PASS / NEEDS MITIGATION | |
| Art. VII — Testing & CI/CD Gates | PASS / NEEDS MITIGATION | |

---

## 2. Architecture & Component Design

### Backend (`backend/src/VidPulse.Api/`)
- Vertical Slice(s) added or modified:
- Infrastructure services / background workers:

### Data Model & Schema Changes
- New tables / columns / indexes / FKs:
- Backwards-compatible migration strategy for Azure SQL:

### API Contracts
| Method | Route | Auth / Role | Rate Limit | Request DTO | Response DTO |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/...` | | | | |

### Web Frontend (`frontend/src/`)
- Routes / `server.mjs` rewrites:
- Components / Zustand stores / React Query keys & invalidations:

### Mobile App (`mobile/`)
- Expo Router screens / navigation:
- RTK Query endpoints / slices / MobX updates:
- Native plugins (`app.json`) & Expo Web fallback:

---

## 3. Risks, Failure Modes & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| | | |

---

## 4. Verification Strategy

- **Backend**: `dotnet test backend/VidPulse.slnx -c Release`
- **Web**: `cd frontend && npm run lint && npm run build && npx playwright test`
- **Mobile**: `cd mobile && npm run typecheck && npm test`
