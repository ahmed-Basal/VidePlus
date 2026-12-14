# Implementation Tasks: [FEATURE NAME]

- **Spec**: `./spec.md`
- **Plan**: `./plan.md`
- **Legend**: `[P]` = Can run in parallel with adjacent `[P]` tasks · `[USn]` = Maps to User Story `n`

---

## Phase 1 — Backend & Database Foundation

- [ ] **T001** [US1] Add/update entities, indexes, and EF Core migration in `backend/src/VidPulse.Api/Infrastructure/Data/`
- [ ] **T002** [US1] Implement Vertical Slice endpoints & validation in `backend/src/VidPulse.Api/Features/`
- [ ] **T003** [P] [US1] Add xUnit unit & integration tests in `backend/tests/VidPulse.Tests/`

## Phase 2 — Web Frontend (`frontend/`)

- [ ] **T004** [P] [US1] Update TypeScript DTO contracts in `frontend/src/lib/types.ts`
- [ ] **T005** [US1] Build/update Web UI pages, components & React Query invalidation
- [ ] **T006** [US1] Add/update `frontend/server.mjs` & `staticwebapp.config.json` rewrites if new dynamic routes were added

## Phase 3 — Mobile App (`mobile/`)

- [ ] **T007** [P] [US1] Update TypeScript DTO contracts & RTK Query endpoints in `mobile/src/types/api.ts` and `mobile/src/store/api/vidpulseApi.ts`
- [ ] **T008** [US1] Build/update Expo Router screens & native/web fallbacks
- [ ] **T009** [P] [US1] Add Jest unit tests in `mobile/__tests__/`

## Phase 4 — End-to-End Verification & Docs

- [ ] **T010** Add Playwright E2E coverage in `frontend/e2e/vidpulse.spec.ts`
- [ ] **T011** Run full verification suite (`dotnet test`, `npm run build`, `npx playwright test`, `mobile npm test`) and update `.specify/specs/000-platform-baseline/`
