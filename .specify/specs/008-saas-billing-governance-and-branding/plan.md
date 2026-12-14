# Technical Implementation Plan: Commercial SaaS Billing, Governance & Branding

- **Spec Reference**: `./spec.md`
- **Status**: `Approved`

---

## 1. Constitution Check

| Article | Compliance Status | Notes / Mitigations |
| :--- | :---: | :--- |
| Art. I — $0/mo Azure Free Tier | PASS | Billing webhooks, audit logs, certificates, and optional Write SAS run cleanly on F1 + Azure SQL Serverless + Blob Managed Identity. |
| Art. II — .NET 10 Vertical Slices & DB | PASS | New `Features/Billing/BillingEndpoints.cs` (`IEndpoint`); `Phase8SaasBillingGovernance` migration + `EnsureSchemaAsync` + `CreateExecutionStrategy()` transactions. |
| Art. III — Security, Auth & Rate Limits | PASS | `FixedTimeEquals` HMAC webhook verification, `ProcessedWebhookEvents` replay protection, `402` plan/seat gates, `403` tenant suspension, CSP `frame-ancestors`. |
| Art. IV — Next.js 15 Static Export & a11y | PASS | `/certificate?code=` static shell + `server.mjs`/`staticwebapp.config.json` rewrites; accessible tabs & `<ConfirmDialog>`. |
| Art. V — Mobile Expo + Redux + MobX + Web | PASS | Verified zero mobile regressions via `npm run typecheck && npm test`. |
| Art. VI — Cross-Platform Parity | PASS | Shared DTOs in `frontend/src/lib/types.ts`. |
| Art. VII — Testing & CI/CD Gates | PASS | Expanded `WorkspaceSaaSTests.cs` (xUnit) + Playwright E2E Tests 10–11. |

---

## 2. Architecture & Schema
- **New Slice**: `Features/Billing/BillingEndpoints.cs`
- **New Common Helpers**: `Common/WorkspacePlanCatalog.cs`, `Common/WorkspaceAuditLogger.cs`
- **New Tables**: `ProcessedWebhookEvents`, `WorkspaceAuditLogs`, `CourseCertificates`
- **Extended Tables**: `Workspaces` (`BillingStatus`, `MaxSeats`, `IsSuspended`, `SuspendedReason`, `SuspendedAtUtc`, `BrandLogoUrl`, `BrandPrimaryColor`, `AllowedEmbedDomains`, `StripeCustomerId`, `StripeSubscriptionId`), `videos` (`PublishAtUtc`).
