# Implementation Tasks: Commercial SaaS Billing, Governance & Branding

- **Spec**: `./spec.md`
- **Plan**: `./plan.md`

---

## Phase 1 — Backend Schema, Billing, Governance & Security

- [x] **T131** `[P1]` `[Backend]` Extend `Workspace` & `Video` and add `ProcessedWebhookEvent`, `WorkspaceAuditLog`, `CourseCertificate` in `Entities.cs` and `AppDbContext.cs`
- [x] **T132** `[P1]` `[Backend]` Generate `Phase8SaasBillingGovernance` EF migration, update `DatabaseInitializer.EnsureSchemaAsync`, `UserDeletionHelper.cs`, and `WorkspaceEndpoints.DeleteWorkspaceAsync`
- [x] **T133** `[P1]` `[Backend]` Create `WorkspacePlanCatalog.cs`, `WorkspaceAuditLogger.cs`, and `MediaStorageService.TryCreateBlobWriteSasUrlAsync`
- [x] **T134** `[P1]` `[Backend]` Implement `Features/Billing/BillingEndpoints.cs` (`/api/billing/plans`, `/api/workspaces/{id}/billing/checkout`, `/api/webhooks/billing` with HMAC-SHA256 & idempotency)
- [x] **T135** `[P1]` `[Backend]` Enforce Plan Lock, `MaxSeats` (`402`), Feature Gating (`402`), Tenant Suspension (`403`), Scheduled Lessons (`PublishAtUtc`), Embed CSP, Audit Logs, Direct Upload SAS, and Course Certificates across `WorkspaceAccessHelper`, `VideoEndpoints`, and `WorkspaceEndpoints`
- [x] **T136** `[P1]` `[Backend]` Add Platform Admin Tenant Governance endpoints (`/api/admin/tenants`, `/suspend`, `/unsuspend`, `/plan`) in `AdminEndpoints.cs`
- [x] **T137** `[P1]` `[Backend]` Add comprehensive integration tests in `WorkspaceSaaSTests.cs`

## Phase 2 — Web Frontend (`frontend/`)

- [x] **T138** `[P1]` `[Web]` Update `types.ts`, `api.ts`, `server.mjs`, `staticwebapp.config.json`, and create `/certificate` verification page
- [x] **T139** `[P1]` `[Web]` Upgrade `WorkspaceClient.tsx` with Billing & Plan tab, Audit Logs tab, Branding & Embed Settings, Suspended banner, and Claim Certificate button
- [x] **T140** `[P1]` `[Web]` Upgrade `VideoForm.tsx` with Scheduled Release (`PublishAtUtc`) picker
- [x] **T141** `[P1]` `[Web]` Upgrade `admin/page.tsx` with `SaaS Tenants` governance & MRR dashboard tab

## Phase 3 — E2E Verification & README Overhaul

- [x] **T142** `[P1]` `[CI/CD]` Update Test 10 & add Playwright E2E Test 11 in `frontend/e2e/vidpulse.spec.ts`
- [x] **T143** `[P1]` `[CI/CD]` Run full-stack verification (`dotnet test`, `frontend` build + `npx playwright test`, `mobile` typecheck + `npm test`)
- [x] **T144** `[P1]` `[CI/CD]` Overhaul `README.md` and sync `.specify/` docs
