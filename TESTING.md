# Grail Bot — testing guide ($0 by default)

Automated tests avoid Playwright, live Shopify checkout, captcha APIs, and paid proxies. **You are not charged per test run.**

## Quick commands (project root)

```powershell
npm install
npm run build:packages
npm test
```

Watch mode while developing:

```powershell
npm run test:watch
```

Client typecheck (UI types):

```powershell
npm run typecheck -w grail-bot-client
```

**Canonical test runner:** root `npm test` (Vitest). The `jest` entry in [package.electron.json](package.electron.json) is legacy from the upstream template and is not used here.

## What runs in CI

On every push/PR to `master` or `main`:

| Workflow | What it does |
|----------|----------------|
| [**Test**](.github/workflows/test.yml) | `npm ci` → `build:packages` → `npm test` |
| [**Security Checks**](.github/workflows/security.yml) | Trivy scan (informational) → `npm run build` → `npm test` |

No secrets, no browser install, no live Shopify.

**Scorecard** (OpenSSF) is **manual-only** from the Actions tab — the legacy Docker image often fails on GitHub’s shared runners (`gcr.io` billing). You do not need it for normal development.

## Test tiers

| Tier | Cost | When |
|------|------|------|
| **Automated (`npm test`)** | $0 | Every change; mock module, fetch fixtures, vault/orchestrator unit tests |
| **Manual smoke** | $0 on Shopify **dev store** | After big checkout/monitor changes — [SETUP.md](SETUP.md) Path B |
| **Optional network** | Free tier only | Set `GRAIL_NETWORK_TESTS=1` to run skipped proxy network test locally |
| **Never in default CI** | Can be expensive | Production retailer drops, captcha solvers, residential proxy pools, Playwright checkout loops |

## What is covered

| Area | Location |
|------|----------|
| UI/runtime mapping | [client/src/lib/taskRuntime.test.ts](client/src/lib/taskRuntime.test.ts) |
| Monitor bus / group tick | [packages/monitor/src/*.test.ts](packages/monitor/src/alertBus.test.ts) |
| Mock site (free simulation) | [packages/sites-mock/src/mock.test.ts](packages/sites-mock/src/mock.test.ts) |
| Shopify URL + JSON poll (mocked `fetch`) | [packages/sites-shopify/src/*.test.ts](packages/sites-shopify/src/parseProductUrl.test.ts) |
| Vault encrypt/decrypt | [packages/vault/src/vault.test.ts](packages/vault/src/vault.test.ts) |
| Orchestrator mock flow + group monitor | [packages/orchestrator/src/orchestrator.test.ts](packages/orchestrator/src/orchestrator.test.ts) |

### Deterministic mock stock

For tests and local scripts, set:

- `GRAIL_MOCK_IN_STOCK=1` — always in stock  
- `GRAIL_MOCK_IN_STOCK=0` — always out of stock  

Unset — random (~15% in stock) for informal demos only.

## Agents and collaborators

After changing worker, orchestrator, monitor, vault, Shopify parser, or `taskRuntime`, run **`npm test`** before marking work complete. See [AGENTS.md](AGENTS.md) §7.

## Manual Shopify dev store (occasional)

Use your Partner **development store** + Bogus gateway — not production cards. Steps in [SETUP.md](SETUP.md) §8. Run this only when you need to validate real theme selectors or checkout, not on every prompt.