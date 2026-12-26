# Grail Bot — Milestones

Phased roadmap from the current **control-plane shell** to **frontier-style** monitor + checkout software. Normative design lives in [ARCHITECTURE.md](ARCHITECTURE.md).

**Legend:** Each phase lists dependencies, deliverables, and **definition of done** (acceptance criteria).

---

## Overview

| Phase | Name | Outcome |
|-------|------|---------|
| 0 | Documentation | Architecture + milestones (this file) |
| 1 | Foundation | Domain model, DB, Accounts UI, task create wired |
| 2 | Worker shell | Orchestrator + mock module + live IPC logs |
| 3 | Shopify monitor | Real stock detection + metrics |
| 4 | Shopify checkout | Playwright E2E on dev store |
| 5 | Frontier UX | Task groups, proxy test, captcha harvester |
| 6 | Nike/SNKRS | Feed monitor + draw/session modes (scoped) |
| 7 | Beyond frontier | Auto-fire, failure taxonomy, remote worker |

```mermaid
flowchart LR
  P0[Phase0 Docs]
  P1[Phase1 Foundation]
  P2[Phase2 Worker]
  P3[Phase3 Monitor]
  P4[Phase4 Checkout]
  P5[Phase5 FrontierUX]
  P6[Phase6 Nike]
  P7[Phase7 Beyond]
  P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7
  P3 --> P4
```

---

## Phase 0 — Documentation and contracts

**Status:** Complete (2026-12-26)

**Dependencies:** None

**Deliverables**

- [ARCHITECTURE.md](ARCHITECTURE.md) — layers, domain model, IPC catalog, security, Shopify + Nike sections, gap matrix, Supabase outline
- [MILESTONES.md](MILESTONES.md) — this document
- README pointers to both docs

**Definition of done**

- [x] IPC invoke + push channels documented and aligned with [electron/preload.ts](electron/preload.ts)
- [x] Single-writer rule for task runtime state documented
- [x] Shopify-first implementation order explicit; Nike/SNKRS specified for Phase 6

---

## Phase 1 — Foundation (core + data model)

**Status:** Complete (2026-12-26)

**Dependencies:** Phase 0

**Deliverables**

| Area | Work |
|------|------|
| `packages/core` | `TaskMode`, `TaskGroup`, `RetailAccount`, `PaymentMethod`, `ShippingProfile`, event types, task state helpers |
| Database | `supabase/migrations/` — tables per [ARCHITECTURE.md §6](ARCHITECTURE.md#6-data-plane--supabase-schema-outline); deprecate reliance on lone [supabase_schema.sql](supabase_schema.sql) |
| Demo | Extend [client/src/lib/demoStore.ts](client/src/lib/demoStore.ts) for new entities |
| UI | New route `/accounts` (Retail accounts CRUD); sidebar entry in [Sidebar.tsx](client/src/components/layout/Sidebar.tsx) |
| UI | Wire [TaskWizard](client/src/components/tasks/TaskWizard.tsx) to `addTask` with valid [Task](client/src/types/models.ts) payload |
| UI | Optional: begin splitting Profiles into shipping-only fields (card fields hidden behind “legacy” until Phase 4 vault) |

**Definition of done**

1. User can create a **retail account** (site label + email; password stored via vault API stub or encrypted local demo field).
2. User can create a **task** from the wizard; it appears in [TaskList](client/src/components/tasks/TaskList.tsx) after reload (Supabase or demo).
3. `packages/core` builds with `tsc` and is importable from `client` (types only) or documented as worker-only until Phase 2.
4. Migration SQL applies cleanly on a fresh Supabase project.

**Risks**

- Scope creep on full vault—acceptable to use **demo encrypted field** + interface for `LocalSecretsVault` until Phase 4.

---

## Phase 2 — Worker shell + mock module

**Status:** Complete (2026-12-26)

**Dependencies:** Phase 1

**Deliverables**

| Area | Work |
|------|------|
| `packages/orchestrator` | Start/stop task, concurrency queue, emit structured events |
| `packages/worker` | Entrypoint invoked from [electron/main.ts](electron/main.ts) (in-process) |
| Mock module | `packages/sites/mock` — scripted transitions `idle → monitoring → submitting → success` with log lines |
| IPC | Implement `start-task`, `stop-task`, `get-task-status`; push `task-update` to renderer |
| UI | [TaskDetail.tsx](client/src/pages/TaskDetail.tsx) shows streaming logs from events + `task_logs` |

**Definition of done**

1. From Electron, **Start** on a task produces visible log lines within 2s without refreshing the page.
2. **Stop** cancels mock flow; status returns to `stopped` or `idle`.
3. Browser-only (`npm run dev` without Electron) still works; shows banner that execution requires desktop app.
4. Orchestrator is the **only** component that sets `running` / `submitting` during execution.

**Risks**

- Electron dev workflow documented (client on :3000 + electron pointing to it).

---

## Phase 3 — Shopify monitor (speed path #1)

**Status:** Complete (2026-12-26)

**Dependencies:** Phase 2, task groups optional but recommended minimal `task_group_id` on tasks

**Deliverables**

| Area | Work |
|------|------|
| `packages/sites/shopify` | `checkStock` via product JSON diff; variant-level availability |
| `packages/monitor` | Scheduler per group; configurable `monitor_interval_ms`; freshness-first alert bus |
| IPC | `monitor-update` payloads; wire group start/stop |
| UI | Dashboard metrics: last detect time, p50/p95 (session or rolling window) |
| Integrations | Optional Discord webhook from user settings |

**Definition of done**

1. Against a **Shopify development store** or approved test storefront, enabling a monitor detects a deliberate variant state change within configured interval + processing overhead (target: sub-second detect on LAN for JSON poll).
2. UI receives `monitor-update` with size list when in stock.
3. No mock random stock in production code path when Electron worker is connected.
4. Password-page-up event documented in logs when store gates (even if checkout not attempted).

**Risks**

- Rate limits—document default delays (e.g. 500–3000 ms) and proxy role `monitor`.

---

## Phase 4 — Shopify checkout (Playwright)

**Status:** Complete (2026-12-26)

**Dependencies:** Phase 3

**Deliverables**

| Area | Work |
|------|------|
| Playwright | Browser pool in worker; one context per task; proxy per context |
| `shopify.checkout` | ATC → checkout → fill shipping/payment from vault decrypt in main |
| Vault v1 | `LocalSecretsVault` in Electron main; payment methods use `vault_ref` |
| IPC | `checkout-success`, `checkout-failure` |
| Security | Remove plaintext card persistence to Supabase on new payment methods |

**Definition of done**

1. End-to-end **test order** on Shopify development store using Bogus/test payment gateway—no production card data.
2. Success path emits `checkout-success` and activity log entry; failure emits coded `checkout-failure`.
3. PAN/CVV never appear in Supabase rows or renderer Network tab after save (inspect metadata only).
4. ~~At least one automated smoke script or documented manual test checklist in repo.~~ **Done:** CI [`.github/workflows/test.yml`](.github/workflows/test.yml) + [TESTING.md](TESTING.md); manual Shopify steps in [SETUP.md](SETUP.md).

**Risks**

- Checkpoint captcha blocks automation until Phase 5 harvester—document “manual checkout” fallback for test.

---

## Phase 5 — Frontier control-plane features

**Dependencies:** Phase 4

**Deliverables**

| Area | Work |
|------|------|
| Task groups UI | CRUD groups; monitor inputs: URL, keywords, variants per [ARCHITECTURE.md](ARCHITECTURE.md) |
| Proxies | Proxy groups by role; implement `test-proxy` in worker |
| Harvester | Electron captcha window; manual solve → token to worker |
| Ops UX | Pre-drop checklist: sessions refreshed, proxies tested, harvester open |
| Concurrency UI | Show `maxConcurrentBrowsers` and queued tasks |

**Definition of done**

1. User runs a **group** with multiple tasks sharing one monitor loop (verify only one poll loop in logs).
2. Proxy test returns latency + working/failed in UI.
3. Shopify checkpoint captcha can be solved manually via harvester and checkout proceeds on dev store.
4. Feature parity with “commercial bot basics” checklist in [ARCHITECTURE.md §1](ARCHITECTURE.md#1-vision-and-scope) for **one** site (Shopify).

---

## Phase 6 — Nike / SNKRS module (hard path)

**Dependencies:** Phase 5

**Deliverables**

| Area | Work |
|------|------|
| `packages/sites/nike-snkrs` | Module skeleton + `healthCheck` |
| Monitor A | Public feed/calendar poll for SKUs (rate-limited, no protected cart APIs in v1) |
| Modes | `RefreshSession`, `DrawBrowser` incremental; `FlowRequest` behind feature flag stub |
| UI | Task mode picker when `site_module_id = nike-snkrs` |
| Accounts | SMS-verified account metadata fields; login proxy required in UI copy |

**Definition of done**

1. **Monitor A:** Detect a known SKU appearing in feed or status change in test harness (mock fixture acceptable for CI; live feed optional manual test).
2. **OR DrawBrowser:** Submit draw entry on Nike test criteria defined in release notes (explicitly **not** “win hyped release”).
3. Errors from bot management surfaces as `BotChallengeError` with user-facing message—no silent failures.
4. ARCHITECTURE.md Nike section updated with any module-specific constraints discovered.

**Risks**

- High maintenance; expect breakage. Module version pin + health dashboard (Phase 7) mitigates.

---

## Phase 7 — Beyond frontier (Grail Bot differentiators)

**Dependencies:** Phase 4 minimum (Phase 6 optional)

**Deliverables**

| Area | Work |
|------|------|
| Auto-fire | Monitor event → start checkout on matching tasks with guardrails (`max_price`, size allowlist) |
| Failure taxonomy | Map errors to codes + suggested fixes in UI |
| Module health | `healthCheck` periodic; warn on selector/API drift |
| Remote worker | Optional: worker registers via WebSocket; UI shows connection status |
| Docs | VPS deployment guide for `packages/worker` |

**Definition of done**

1. User enables auto-fire on a dev store; restock triggers checkout without manual Start (with guardrails enforced).
2. Failed task shows categorized reason (proxy, captcha, OOS, payment, bot challenge, network).
3. Remote worker doc allows running worker on second machine with shared Supabase project (secrets stay on worker host).

---

## Cross-cutting quality gates (all phases)

- Typecheck: `client` + `packages/*` pass `tsc` where applicable.
- No new plaintext card/password columns in Supabase after Phase 4.
- Execution features degrade gracefully in demo/web-only mode.
- CHANGELOG or milestone status table updated at phase completion.

---

## Tracking progress

Update the **Status** line under each phase when complete. Optional: link PRs or dates in a table:

| Phase | Completed |
|-------|-----------|
| 0 | 2026-12-26 |
| 1 | 2026-12-26 |
| 2 | 2026-12-26 |
| 3 | 2026-12-26 |
| 4 | 2026-12-26 |
| 5 | |
| 6 | |
| 7 | |

---

## Related documents

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [README.md](README.md)