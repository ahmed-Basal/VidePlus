# VidPulse (VidePlus) — GitHub Spec Kit

Welcome to the **Spec-Driven Development (SDD)** workspace for **VidPulse**, a cross-platform video streaming and creator studio platform (`.NET 10` Vertical Slice API + `Next.js 15` Static Web App + `Expo / React Native` Mobile App, deployed at `$0/mo` on Azure Free Tier + GitHub Pages/Releases).

---

## Directory Structure

```text
.specify/
├── README.md                                  # This index & roadmap dashboard
├── tasks.md                                   # Master checklist (T001–T116) covering all P0, P1 & P2 work
├── memory/
│   └── constitution.md                        # Project-wide governing principles & non-negotiable gates
├── templates/
│   ├── spec-template.md                       # Feature specification template
│   ├── plan-template.md                       # Technical implementation plan template
│   └── tasks-template.md                      # Sequenced task checklist template
├── scripts/
│   └── new-feature.ps1                        # PowerShell scaffolder for new numbered feature specs
└── specs/
    ├── 000-platform-baseline/                 # Living spec of everything currently built (as-is)
    │   ├── spec.md
    │   ├── plan.md
    │   ├── data-model.md
    │   └── contracts/api-inventory.md
    ├── 001-stability-security-and-parity/     # P0 — Critical bug fixes, security hardening, CI/CD & Web↔Mobile parity
    ├── 002-public-channels-and-user-profiles/ # P1 — Public channel pages, @handles, avatars/banners, account settings
    ├── 003-advanced-comments-and-engagement/  # P1 — Replies, edit/likes/pinning, Liked Videos, search UX & pagination
    ├── 004-video-lifecycle-and-player-pro/    # P1 — Visibility/drafts/duration/tags/chapters/captions + Pro Web & Mobile player
    ├── 005-playlists-pro-and-moderation/      # P2 — Playlist edit/reorder/sharing + Reporting, Moderator Queue & Audit logs
    ├── 006-analytics-notifications-and-native/# P2 — Time-series analytics, Push (FCM/APNs), Deep Links, Offline, Theme & a11y
    ├── 007-private-workspaces-and-learning-saas/ # P1 — Multi-Tenant Private Workspaces, Signed Playback, Quotas & Course Progress
    └── 008-saas-billing-governance-and-branding/ # P1 — Commercial SaaS Billing, Plan/Seat Gating, Audit Logs, Tenant Admin & Certificates
```

---

## Spec Roadmap & Execution Status

| Spec ID | Feature Initiative | Priority | Layers Impacted | Status |
| :--- | :--- | :---: | :--- | :---: |
| [`000-platform-baseline`](specs/000-platform-baseline/spec.md) | Existing Platform Baseline (8 Slices, 16 Web Routes, 18 Mobile Screens) | Baseline | Backend, Web, Mobile, CI/CD | Implemented |
| [`001-stability-security-and-parity`](specs/001-stability-security-and-parity/spec.md) | Stability, Security Hardening, CI/CD & Web↔Mobile Parity | **P0** | Backend, Web, Mobile, CI/CD | Implemented |
| [`002-public-channels-and-user-profiles`](specs/002-public-channels-and-user-profiles/spec.md) | Public Channel Pages, Avatars/Banners & User Account Settings | **P1** | Backend, Web, Mobile | Implemented |
| [`003-advanced-comments-and-engagement`](specs/003-advanced-comments-and-engagement/spec.md) | Threaded Comments, Liked Videos Library & Advanced Discovery | **P1** | Backend, Web, Mobile | Implemented |
| [`004-video-lifecycle-and-player-pro`](specs/004-video-lifecycle-and-player-pro/spec.md) | Video Lifecycle (Privacy/Tags/Chapters/Captions) & Pro Player | **P1** | Backend, Web, Mobile | Planned |
| [`005-playlists-pro-and-moderation`](specs/005-playlists-pro-and-moderation/spec.md) | Playlists Pro, Content Reporting & Trust/Safety Moderation | **P2** | Backend, Web, Mobile | Planned |
| [`006-analytics-notifications-and-native`](specs/006-analytics-notifications-and-native/spec.md) | Time-Series Analytics, Native Push, Offline, Web Theme & a11y | **P2** | Backend, Web, Mobile | Planned |
| [`007-private-workspaces-and-learning-saas`](specs/007-private-workspaces-and-learning-saas/spec.md) | Multi-Tenant Private Workspaces, Signed Playback, Quotas & Course Progress | **P1** | Backend, Web, CI/CD | Implemented |
| [`008-saas-billing-governance-and-branding`](specs/008-saas-billing-governance-and-branding/spec.md) | Commercial SaaS Billing, Plan/Seat Gating, Audit Logs, Tenant Admin & Certificates | **P1** | Backend, Web, CI/CD | Implemented |

---

## How to Work with This Spec Kit

1. **Read the Constitution first**: Always validate new design decisions against [`memory/constitution.md`](memory/constitution.md).
2. **Pick a spec in priority order** (`001` → `006`): Open its `spec.md` (what & why), `plan.md` (architecture & schema/API design), and `tasks.md` (sequenced `T001..Tnnn` implementation checklist).
3. **Add a new feature**: Run `.\.specify\scripts\new-feature.ps1 -Name "short-feature-slug"` from the repository root to scaffold the next numbered folder from `.specify/templates/`.
4. **Keep `000-platform-baseline/` current**: Whenever a numbered spec (`001`–`006`) is implemented and verified, promote its endpoints, tables, and screens into `000-platform-baseline/`.
