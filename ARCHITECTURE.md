# Grail Bot — System Architecture

This document is **normative**: it describes how Grail Bot is intended to work at frontier parity (commercial sneaker/checkout automation UX and reliability). Implementation status is tracked in [MILESTONES.md](MILESTONES.md).

## 1. Vision and scope

Grail Bot is two coupled systems:

| Plane | Responsibility |
|-------|----------------|
| **Control plane** | Configure accounts, proxies, task groups, tasks; observe logs, metrics, and outcomes |
| **Execution plane** | Poll for stock, run checkout flows, manage browser sessions, emit real-time events |

**Frontier parity target** (staged, not day-one): task groups with **group-level monitors**, per-retailer **site modules**, **captcha harvesters**, proxy/account ops, and concurrent task orchestration—not hundreds of retailers on launch.

**Out of scope for architecture detail:** instructions to evade retailer bot defenses. Adapters must document which **layers** they depend on (browser session, public feeds, queues) and fail with actionable errors—not bypass playbooks.

### Legal and compliance

Automation may violate retailer Terms of Service and payment network rules. Grail Bot is designed for **education**, **personal tooling on permitted stores**, and **test environments** (e.g. Shopify development stores). Operators are responsible for lawful, ethical use.

---

## 2. Release taxonomy and task modes

User-visible **speed** depends on release type. The product must surface the correct **task mode** so users do not optimize latency on raffles.

### Nike / SNKRS (representative)

| Method | Behavior | Speed relevance |
|--------|----------|-----------------|
| **FLOW** | First-come, first-served checkout | **High** — monitor + checkout latency |
| **LEO** | Entry window + server-side queue/selection | **Medium** — enter early; outcome not purely speed |
| **DAN** | Raffle draw | **Low** — valid entry in window; winner picked server-side |

### Shopify boutiques (representative)

| Pattern | Behavior | Speed relevance |
|---------|----------|-----------------|
| **FCFS** | Live cart/checkout | **High** |
| **Password page** | Store gated until password dropped | Monitor password-up/down |
| **Checkpoint** | hCaptcha/reCAPTCHA before checkout | Harvester / manual solve |

### `TaskMode` (target enum in `packages/core`)

```text
MonitorOnly          # poll until stock; optional auto-checkout
CheckoutOnly         # assume in-stock or triggered by monitor
MonitorThenCheckout  # default FCFS
RefreshSession       # retail account session refresh (Nike/SNKRS)
DrawBrowser          # browser-based draw entry (Nike/SNKRS)
DrawRequest          # HTTP draw entry (feature-flagged, module-specific)
FlowRequest          # FCFS HTTP path (Nike FLOW; high maintenance)
SetDefaults          # set default profile on retailer account
```

Each **site module** declares `supportedModes` and which **monitor input types** it accepts.

---

## 3. Layered architecture

```mermaid
flowchart TB
  subgraph control [ControlPlane]
    UI[client React]
    Ctx[AuthContext AppContext]
    UI --> Ctx
  end

  subgraph data [DataPlane]
    SB[(Supabase)]
    Demo[demoStore]
    Meta[Non-secret metadata]
  end

  subgraph secrets [SecretsPlane]
    Vault[LocalSecretsVault]
  end

  subgraph exec [ExecutionPlane]
    Main[electron main]
    Orch[TaskOrchestrator]
    Mon[MonitorScheduler]
    Worker[Playwright pool]
    Sites[SiteModules]
    Main --> Orch
    Orch --> Mon
    Orch --> Sites
    Sites --> Worker
  end

  UI -->|window.api IPC| Main
  Ctx --> SB
  Ctx --> Demo
  Orch --> Vault
  Orch -->|events| UI
  Orch --> SB
  Meta --> SB
```

| Layer | Location today | Target |
|-------|----------------|--------|
| Control plane | [client/src/](client/src/) | Unchanged; add Accounts, Task Groups UI |
| Data plane | [client/src/lib/supabaseClient.ts](client/src/lib/supabaseClient.ts), [demoStore.ts](client/src/lib/demoStore.ts) | Full schema; orchestrator writes task runtime state |
| Execution plane | [electron/main.ts](electron/main.ts) stubs | `packages/worker`, `packages/orchestrator`, `packages/sites/*` |
| Secrets plane | Card/password in profile rows (legacy) | Vault refs only in DB; decrypt in main/worker |

### Runtime recommendation

- **Renderer:** React only—no Playwright, no raw retailer passwords in persisted state.
- **Electron main:** IPC bridge, vault access, spawns **in-process worker** (v1).
- **Worker package:** Same code runnable headless on a **VPS** (v2 transport: WebSocket/HTTP—optional, Phase 7).

Browser dev uses [client/src/mockElectronApi.ts](client/src/mockElectronApi.ts); execution features require Electron or connected worker.

### Single writer for task runtime state

While a task is **running**, the **orchestrator** owns status transitions (`monitoring`, `carted`, `submitting`, …). The UI may request `start` / `stop` / `reset`; it must not optimistically set `success` without an orchestrator event. Persistent fields sync to Supabase (or demo) via orchestrator or a thin sync layer invoked from main.

---

## 4. Repository layout (target monorepo)

```text
Grail Bot/
├── client/                    # React + Vite UI
├── electron/                  # BrowserWindow, preload, IPC
├── packages/
│   ├── core/                  # Types, TaskMode, events, state machine
│   ├── orchestrator/          # Concurrency, task lifecycle
│   ├── monitor/               # Group schedulers, alert bus, metrics
│   ├── worker/                # Playwright pool, adapter host
│   └── sites/
│       ├── shopify/           # First implementation target
│       └── nike-snkrs/        # Documented; Phase 6+
├── supabase/
│   └── migrations/            # Versioned SQL
├── ARCHITECTURE.md
├── MILESTONES.md
└── supabase_schema.sql        # Legacy; migrate to supabase/migrations/
```

Root `package.json` will use npm workspaces and scripts: `dev` (client), `dev:electron`, `build:worker`.

---

## 5. Domain model

### Entities

| Entity | Purpose | Storage |
|--------|---------|---------|
| **RetailAccount** | Retailer login, site tag, optional login proxy, session timestamps | DB row + `vault_ref` for password |
| **PaymentMethod** | Nickname, last4, exp; billing zip | `vault_ref` for PAN/CVV; DB metadata only |
| **ShippingProfile** | Name, address, phone, email for checkout | DB (non-secret) |
| **Proxy** | Host, port, type, credentials | DB; optional `vault_ref` for password |
| **ProxyGroup** | Named set + role: `monitor` \| `checkout` \| `login` | DB |
| **TaskGroup** | Single `site_module_id`, monitor delay, shared inputs | DB |
| **MonitorInput** | Type + payload (keyword, URL, variant, PID) | DB, FK → TaskGroup |
| **Task** | Size, qty, mode, FKs to group, account, payment, shipping, proxy group | DB |
| **TaskLog** | Timestamped lines from orchestrator | DB append-only |
| **ActivityLog** | User-facing feed (dashboard) | DB |

### Migration from current UI

Today [Profiles](client/src/pages/Profiles.tsx) combines **shipping + card** in one record ([ProfileForm.tsx](client/src/components/profiles/ProfileForm.tsx)). Target:

1. **ShippingProfile** — address book.
2. **PaymentMethod** — vault-backed cards.
3. **RetailAccount** — new **Accounts** sidebar page.
4. Legacy profiles remain readable until migration script maps them to shipping + payment refs.

---

## 6. Data plane — Supabase schema outline

Existing [supabase_schema.sql](supabase_schema.sql) only defines `accounts` (generator). Target migrations live under `supabase/migrations/`. Below is the logical model; column types are indicative.

### `retail_accounts`

| Column | Notes |
|--------|--------|
| `id` | uuid PK |
| `user_id` | FK auth.users |
| `site_module_id` | e.g. `shopify`, `nike-snkrs` |
| `label` | User nickname |
| `email` | Login identifier (non-secret) |
| `vault_ref` | Pointer to encrypted password blob |
| `login_proxy_id` | nullable FK proxies |
| `session_status` | `unknown` \| `valid` \| `expired` \| `banned` |
| `last_session_refresh_at` | timestamptz |
| `created_at`, `updated_at` | |

### `payment_methods`

| Column | Notes |
|--------|--------|
| `id` | uuid PK |
| `user_id` | |
| `label` | |
| `cardholder_name` | |
| `last4` | |
| `exp_month`, `exp_year` | |
| `billing_zip` | optional AVS |
| `vault_ref` | PAN + CVV encrypted |
| `created_at` | |

### `shipping_profiles`

| Column | Notes |
|--------|--------|
| `id` | uuid PK |
| `user_id` | |
| `name` | |
| `first_name`, `last_name`, `email`, `phone` | |
| `address1`, `address2`, `city`, `state`, `zip`, `country` | |
| `default_payment_method_id` | nullable FK |
| `created_at`, `updated_at` | |

### `proxy_groups` / `proxy_group_members`

- Group: `id`, `user_id`, `name`, `role` (`monitor` \| `checkout` \| `login`).
- Members: `group_id`, `proxy_id`, `sort_order`.

### `proxies` (extend current concept)

- Add `user_id`, `vault_ref` for proxy password if not inline encrypted.

### `task_groups`

| Column | Notes |
|--------|--------|
| `id` | uuid PK |
| `user_id` | |
| `name` | |
| `site_module_id` | |
| `monitor_interval_ms` | default poll delay |
| `auto_checkout` | boolean |
| `created_at` | |

### `monitor_inputs`

| Column | Notes |
|--------|--------|
| `id` | uuid PK |
| `task_group_id` | FK |
| `input_type` | `keyword` \| `url` \| `variant` \| `pid` |
| `payload` | text (JSON or raw string per type) |
| `enabled` | boolean |

### `tasks` (extend current)

- `task_group_id`, `retail_account_id`, `payment_method_id`, `shipping_profile_id`, `proxy_group_id`
- `mode` | `TaskMode` |
- `size`, `quantity`, `max_price_cents` optional guardrail
- `status` | runtime enum |
- `message`, `product_url`, `sku`, `site`

### `task_logs`

| Column | Notes |
|--------|--------|
| `id` | bigserial |
| `task_id` | FK |
| `level` | `info` \| `warn` \| `error` |
| `message` | text |
| `created_at` | |

### `settings` (per user)

- Captcha provider keys → prefer `vault_ref` not plaintext.
- `discord_webhook`, `slack_webhook`, delays, risk mode (existing [AppContext](client/src/context/AppContext.tsx) shape).

### Row Level Security

All tables: `user_id = auth.uid()` for SELECT/INSERT/UPDATE/DELETE. Demo mode bypasses Supabase entirely ([config.ts](client/src/lib/config.ts)).

### Vault references

`vault_ref` is an opaque id. **LocalSecretsVault** (Electron main / worker):

- Encrypts blobs with AES-256-GCM (or OS keychain where available).
- Maps `vault_ref` → ciphertext on disk under user data dir (not Supabase).
- Renderer receives only metadata (last4, labels).

---

## 7. Site module plugin contract

Each module: `packages/sites/<moduleId>/index.ts`.

### Required surface

```typescript
interface SiteModule {
  moduleId: string;
  supportedModes: TaskMode[];
  supportedMonitorInputTypes: MonitorInputType[];

  checkStock(ctx: ModuleContext, input: MonitorInput): Promise<StockResult>;
  checkout(ctx: ModuleContext, task: Task): Promise<CheckoutResult>;
  refreshSession?(ctx: ModuleContext, account: RetailAccount): Promise<SessionResult>;
  healthCheck(ctx: ModuleContext): Promise<HealthResult>;
}
```

### `ModuleContext` (injected)

- Logger, metrics sink, proxy resolver, vault decrypt (checkout only), Playwright browser pool handle, settings snapshot.

### Shopify (`shopify`) — implement first

| Capability | Approach |
|------------|----------|
| Monitor | Poll product JSON / collection endpoints; diff variants; detect password page |
| Input types | `url`, `keyword` (store-scoped), `variant` |
| Checkout | Playwright: ATC → checkout → shipping/payment injection from vault |
| Modes | `MonitorOnly`, `MonitorThenCheckout`, `CheckoutOnly` |
| Checkpoint | Detect captcha; request harvester token from main process |

### Nike / SNKRS (`nike-snkrs`) — specify now, implement Phase 6

| Capability | Approach |
|------------|----------|
| Monitor (phase A) | Public product feed endpoints for calendar/restock signals (rate-limited) |
| Draw entry | `DrawBrowser` — Playwright session with pre-warmed account |
| FLOW | `FlowRequest` — optional HTTP path; high breakage; feature flag |
| Session | `RefreshSession` — scheduled before drops; dedicated login proxy per account |
| Protected APIs | Login/cart behind bot management—adapters report `BotChallengeError`, do not document bypass |

---

## 8. Monitor subsystem

### Group-level monitoring

One **polling loop per TaskGroup**, not per Task. When stock matches group rules, orchestrator marks eligible tasks in that group and optionally triggers checkout.

### Alert bus

Internal queue between adapters and notifiers:

- **Freshness-first:** if backlog grows, drop oldest events (restock signals decay in seconds).
- Sinks: IPC `monitor-update`, Supabase activity, Discord webhook ([Settings](client/src/pages/Settings.tsx)).

### Metrics (Grail Bot differentiator)

Per group/store: `detected_at`, `notified_at`, rolling p50/p95 detect-to-notify. Surfaced on Dashboard.

### UI mapping

Replace mock polling in [ProductMonitor.tsx](client/src/components/tasks/ProductMonitor.tsx) with subscription to `monitor-update` and persisted metrics.

---

## 9. Orchestrator and checkout

### State machine

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> monitoring: startMonitor
  monitoring --> carted: stockDetected
  carted --> submitting: beginCheckout
  submitting --> success: orderConfirmed
  submitting --> error: failure
  monitoring --> error: timeoutOrBan
  idle --> stopped: userStop
  monitoring --> stopped: userStop
  submitting --> stopped: userStop
  error --> idle: reset
  success --> idle: reset
```

Extend [Task status type](client/src/types/models.ts) to include `carted`, `submitting`, `stopped` as needed.

### Concurrency

Default cap: `maxConcurrentBrowsers = max(1, floor(cpuCores / 4))` (configurable). Additional tasks queue in `idle` with reason `queued_capacity`.

### Playwright pool

- One browser per machine; isolated **context** per task with proxy + user agent.
- Clean shutdown on `stop-task`.

---

## 10. IPC and events

### Invoke channels ([electron/preload.ts](electron/preload.ts))

| Channel | Direction | Purpose |
|---------|-----------|---------|
| `start-task` | UI → main | Begin orchestration for task id / config |
| `stop-task` | UI → main | Cancel task |
| `get-task-status` | UI → main | Snapshot |
| `get-all-tasks` | UI → main | Runtime list (optional vs Supabase) |
| `monitor-product` | UI → main | Legacy/single-URL monitor; prefer task group |
| `stop-monitor` | UI → main | Stop monitor id |
| `test-proxy` | UI → main | Health check via worker |
| `save-profile` / `get-profiles` | UI → main | Optional local cache; prefer Supabase + vault |
| `get-settings` / `update-settings` | UI → main | Local overrides |
| `check-for-updates` | UI → main | Electron updater |

**Target additions:** `start-task-group`, `stop-task-group`, `refresh-session`, `harvester-request-token`.

### Push channels (main → UI)

| Channel | Payload |
|---------|---------|
| `task-update` | `{ taskId, status, message?, logs? }` |
| `monitor-update` | `{ groupId, product, inStock, sizes?, metrics? }` |
| `checkout-success` | `{ taskId, orderId?, receipt? }` |
| `checkout-failure` | `{ taskId, code, message }` |
| `proxy-status-change` | `{ proxyId, status, latencyMs? }` |
| `update-available` / `update-downloaded` | Updater |

Main forwards events from orchestrator to `webContents.send`. [AppContext](client/src/context/AppContext.tsx) should subscribe once and merge into React state + Supabase.

---

## 11. Captcha harvesters (frontier)

Electron **BrowserWindow** pool:

- Categories: `shopify_checkpoint`, `shopify_checkout`, `hcaptcha_generic`, etc.
- Manual solve v1; third-party providers v2 (settings: captcha provider + API key in vault).
- Harvesters receive captcha URL from worker; return token via IPC.

Do not run harvesters in React renderer.

---

## 12. Security architecture

| Data | Rule |
|------|------|
| Retail passwords | Vault only |
| PAN / CVV | Vault only; never log |
| Proxy passwords | Vault or encrypted column |
| Supabase anon key | Client env only; RLS enforced |
| Demo mode | localStorage only; no cloud |

Renderer may collect card/password **transiently** in forms but must send to main for vault write—not `supabase.from('profiles').insert` with plaintext card fields (legacy path to remove).

---

## 13. Deployment modes

| Mode | Control plane | Execution | Secrets |
|------|---------------|-----------|---------|
| Web + demo | Yes | No | Browser localStorage demo |
| Web + Supabase | Yes | No* | N/A |
| Electron local | Yes | Yes | Local vault |
| Worker on VPS | Optional remote UI | Yes | Vault on VPS |

\*Unless a remote worker registers (Phase 7).

---

## 14. Current vs target gap matrix

| Component | Current | Target |
|-----------|---------|--------|
| [client/src/pages/Tasks.tsx](client/src/pages/Tasks.tsx) | List + wizard | Task groups + group monitors |
| [TaskWizard](client/src/components/tasks/TaskWizard.tsx) | Does not call `addTask` | Full create + mode + FKs |
| [ProductMonitor](client/src/components/tasks/ProductMonitor.tsx) | Mock random stock | IPC + Shopify adapter |
| [Profiles](client/src/pages/Profiles.tsx) | Shipping + card combined | Split shipping / payment |
| Retail accounts | [AccountGenerator](client/src/components/AccountGenerator.tsx) mock only | Accounts page + vault |
| [electron/main.ts](electron/main.ts) | `console.log` stubs | Orchestrator + worker |
| [AppContext startTask](client/src/context/AppContext.tsx) | Updates DB + optional IPC | IPC-first; orchestrator syncs DB |
| [supabase_schema.sql](supabase_schema.sql) | `accounts` only | Full migrations |
| [packages/*](packages/) | Missing | core, orchestrator, monitor, worker, sites |

---

## 15. Related documents

- [MILESTONES.md](MILESTONES.md) — phased delivery and acceptance criteria
- [SUPABASE_SETUP.md](SUPABASE_SETUP.md) — env setup (update as migrations land)
- [client/ENV_SETUP.txt](client/ENV_SETUP.txt) — demo vs Supabase

---

## Document history

| Version | Date | Notes |
|---------|------|--------|
| 1.0 | 2026-12-26 | Initial architecture per Phase 0 plan |