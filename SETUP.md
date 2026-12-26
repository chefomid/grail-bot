# Grail Bot — step-by-step setup (beginner friendly)

This guide assumes you are on **Windows** and your project folder is something like:

`C:\Users\YourName\OneDrive\Desktop\AXIOM\Grail Bot`

You can use Grail Bot in two ways:

| Path | What you get | Best for |
|------|----------------|----------|
| **A — Demo (browser only)** | UI + fake local data | Learning the screens, no Shopify yet |
| **B — Desktop worker** | Real monitor + checkout in Electron | Shopify dev store testing (Phase 4) |

**Path A takes ~10 minutes. Path B adds ~20–30 minutes** (Shopify + Playwright + Electron).

---

## Table of contents

1. [Install Node.js](#1-install-nodejs)
2. [Open the project in Cursor](#2-open-the-project-in-cursor)
3. [Open a terminal in the project folder](#3-open-a-terminal-in-the-project-folder)
4. [One-time: install npm packages](#4-one-time-install-npm-packages)
5. [Path A — Run demo mode in the browser](#5-path-a--run-demo-mode-in-the-browser)
6. [Path B — Prerequisites (Shopify + Playwright)](#6-path-b--prerequisites-shopify--playwright)
7. [Path B — Build worker + run Electron](#7-path-b--build-worker--run-electron)
8. [Path B — First real monitor test (click-by-click in the app)](#8-path-b--first-real-monitor-test-click-by-click-in-the-app)
9. [Optional — Supabase cloud database](#9-optional--supabase-cloud-database)
10. [Optional — Environment file reference](#10-optional--environment-file-reference)
11. [Troubleshooting](#11-troubleshooting)

---

## 1. Install Node.js

Grail Bot needs **Node.js 20 or newer**.

1. Open your browser and go to: **https://nodejs.org/**
2. Click the green button for **LTS** (recommended).
3. Run the downloaded `.msi` installer.
4. Click **Next** through the wizard (defaults are fine). Keep **“Add to PATH”** enabled.
5. When finished, **close and reopen** Cursor (or any open terminals).

**Check that it worked:**

1. Press **Windows key**, type **PowerShell**, open **Windows PowerShell**.
2. Copy and paste this line, then press **Enter**:

   ```powershell
   node -v
   ```

   You should see something like `v20.x.x` or `v22.x.x`.

3. Then run:

   ```powershell
   npm -v
   ```

   You should see a version number (for example `10.x.x`).

If `node` is “not recognized”, reinstall Node and restart the PC once.

---

## 2. Open the project in Cursor

1. Open **Cursor**.
2. Menu: **File → Open Folder…**
3. Browse to your **Grail Bot** folder (the one that contains `package.json`, `client`, `electron`, `packages`).
4. Click **Select Folder**.

You should see the file tree on the left with folders like `client`, `electron`, `packages`.

---

## 3. Open a terminal in the project folder

**In Cursor:**

1. Menu: **Terminal → New Terminal** (or press **Ctrl + `** — the backtick key, above Tab).
2. Look at the terminal prompt. The path should end with `Grail Bot` (your project root).

If the terminal opened inside `client` instead of the root:

```powershell
cd ..
```

Until you see the `Grail Bot` folder in the path.

**All commands below are run from the project root** unless we say otherwise.

---

## 4. One-time: install npm packages

In the Cursor terminal (project root), copy-paste **one line at a time**:

```powershell
npm install
```

Wait until it finishes (can take 1–3 minutes). You should not see a red `ENOENT` or failed install at the end.

Then build the background “worker” code (required for Path B, harmless for Path A):

```powershell
npm run build:packages
```

You should see several lines ending with `@grail-bot/worker` and no TypeScript errors.

Optional — run **free automated tests** (no Shopify, no cost):

```powershell
npm test
```

See [TESTING.md](TESTING.md) for what this covers.

---

## 5. Path A — Run demo mode in the browser

Demo mode **does not need** Supabase, Shopify, or `.env`. Data is stored in your browser only.

### 5.1 Start the web app

In the project root terminal:

```powershell
npm run dev
```

Wait until you see a line like:

`Local:   http://localhost:3000/`

**Leave this terminal running.** Do not close it while you use the app.

### 5.2 Open the app in your browser

1. Open **Chrome** or **Edge**.
2. In the address bar, type exactly: **http://localhost:3000**
3. Press **Enter**.

You may see a banner about **demo mode** — that is expected.

### 5.3 Sign in (any fake credentials)

1. On the login page, type any email, for example: `test@example.com`
2. Type any password, for example: `password123`
3. Click **Sign in** (or equivalent button).

Demo mode accepts **any** email/password.

### 5.4 Click around (what each menu does)

Use the **left sidebar**:

| Menu item | What to try |
|-----------|-------------|
| **Dashboard** | Overview stats and activity |
| **Tasks** | List of checkout tasks |
| **Task groups** | Shared product monitors (real monitoring needs Path B) |
| **Accounts** | Saved retailer logins (passwords stay in desktop vault on Path B) |
| **Profiles** | Shipping + card (combined “legacy” profile for checkout) |
| **Proxies** | Proxy list (optional) |
| **Settings** | Delays, webhooks, etc. |

**Create a demo task:**

1. Sidebar → **Tasks**
2. Click the button to **create / add** a task (often **New task** or a **+** — opens the wizard).
3. Step through the wizard:
   - Pick site **Mock (dev)** if you only want to test UI without Shopify.
   - Paste any valid-looking URL in **Product URL**, e.g. `https://example.com/products/test`
   - Pick a size and a profile (create a profile first under **Profiles** if empty).
4. Finish the wizard.

**Start a task in demo (browser only):** clicking **Start** will show a toast like **“Desktop required”** — that is normal in the browser. Real execution needs **Path B**.

To **stop** the dev server: click the terminal panel, press **Ctrl + C**, then `Y` if asked.

---

## 6. Path B — Prerequisites (Shopify + Playwright)

Path B runs the **desktop app (Electron)** so stock checks and checkout run on your PC, not in the browser tab.

### 6.1 Shopify development store (your account)

You need a **Shopify store you control** (a free **development store** from the Shopify Partner program is ideal).

High level (Shopify’s UI changes sometimes; names may vary slightly):

1. Go to **https://www.shopify.com/partners** and sign up / log in.
2. In the Partner dashboard, create a **Development store**.
3. Open that store’s admin. Note your store URL, shaped like:  
   `https://your-store-name.myshopify.com`
4. Add at least **one product** (Products → Add product) so you have a product page to monitor.
5. Open the product on the storefront and **copy the full product URL** from the browser address bar, e.g.  
   `https://your-store-name.myshopify.com/products/my-test-sneaker`

**Password-protected stores:** If visitors see a **store password** page, monitoring may fail until you turn off the password (Online Store → Preferences) or use a public dev product URL.

**Test payments:** On a dev store, enable **Bogus Gateway** (or Shopify’s test payment mode) so checkout tests do not charge real cards. Use fake card numbers Shopify documents for test mode.

### 6.2 Install Playwright’s Chromium browser

Playwright downloads a Chromium browser used for checkout automation.

From the **project root**, run:

```powershell
cd packages\sites-shopify
npx playwright install chromium
cd ..\..
```

The download can be large (~150MB+). Wait until it completes with no error.

### 6.3 Tell the worker your store URLs (environment variables)

On Windows, the easiest way for a first run is to set variables **in the same terminal session** where you start Electron.

Replace the placeholders with **your** URLs (keep `https://`, no trailing spaces):

```powershell
$env:GRAIL_SHOPIFY_STORE_URL="https://your-store-name.myshopify.com"
$env:GRAIL_TEST_PRODUCT_URL="https://your-store-name.myshopify.com/products/your-product-handle"
```

Optional extra encryption passphrase for the local vault file:

```powershell
$env:GRAIL_VAULT_PASSPHRASE="pick-a-long-secret-phrase-only-you-know"
```

These `$env:...` lines must be run **again** if you close that terminal (they are not permanent unless you set Windows system environment variables).

---

## 7. Path B — Desktop app (one command)

### Single terminal — run everything

From the project root (use your real folder path):

```powershell
cd "C:\Users\YourName\OneDrive\Desktop\AXIOM\Grail Bot"
```

Optional — Shopify env vars in **this same terminal** before starting (see [6.3](#63-tell-the-worker-your-store-urls-environment-variables)):

```powershell
$env:GRAIL_SHOPIFY_STORE_URL="https://your-store-name.myshopify.com"
$env:GRAIL_TEST_PRODUCT_URL="https://your-store-name.myshopify.com/products/your-handle"
```

Start **UI + worker rebuild/watch + Electron**:

```powershell
npm run dev:all
```

This will:

1. Build worker packages and Electron once (`build:packages`, `build:electron`).
2. Start the web UI at **http://localhost:3000** (Vite).
3. Watch-compile all `packages/*` and `electron/` when you save code.
4. Open the **Grail Bot desktop window** when the UI is ready (full worker + vault).

Leave this terminal running while you work. Stop with **Ctrl + C**.

`npm run dev` is **browser-only** (no Electron). `npm run dev:all` is the full stack.

### Manual two-terminal flow (optional)

If `dev:all` is too heavy on a slow PC: Terminal 1 → `npm run dev`. Terminal 2 → `npm run build:packages`, `npm run build:electron`, then `npm run start:electron` (with `$env:NODE_ENV="development"` or use `start:electron` after setting env).

A **Grail Bot** desktop window loads the UI from `http://localhost:3000` with `window.api` enabled (worker + vault).

**If you see “Worker not loaded”** in the UI or devtools console → run `npm run build:packages` again, then restart Electron.

**DevTools:** Electron may open developer tools automatically in development. You can close that panel with the **X** if it gets in the way.

---

## 8. Path B — First real monitor test (click-by-click in the app)

Do this **inside the Electron window** (not a separate browser tab, or worker features may be missing).

### 8.1 Create a profile (shipping + test card)

1. Sidebar → **Profiles**
2. Click **New Profile** (or **+**)
3. Fill **shipping** with your details (can be fake for dev).
4. Fill **billing / card** with Shopify **test** card numbers for Bogus gateway (see Shopify admin help for current test numbers).
5. Save.

### 8.2 Create a task group + monitor URL

1. Sidebar → **Task groups**
2. Under **New group**, type a name (e.g. `My Shopify group`)
3. Site: **Shopify**
4. Click **Create**
5. Under **Monitor input (URL)**, select your group
6. Paste your **full product URL** from step [6.1](#61-shopify-development-store-your-account)
7. Click **Add monitor URL**

### 8.3 Create a task linked to the group

1. Sidebar → **Tasks**
2. Open the task wizard (**New task** / **+**)
3. **Task group:** pick the group you created
4. **Site:** Shopify
5. **Product URL:** same product URL
6. **Size:** pick a size your product uses (or a label your theme expects)
7. **Profile:** pick the profile you created
8. Finish / save

### 8.4 Start monitoring

1. Sidebar → **Task groups**
2. On your group card, click **Start monitor**
3. Watch:
   - **Dashboard** — “Last monitor tick” time may update
   - **Task detail** — open the task for log lines
   - **Toasts** (bottom-right) — stock / checkout messages

### 8.5 Start a single task (checkout / mock flow)

1. Sidebar → **Tasks**
2. Click **Start** on a task  
   - Site **Mock (dev)** runs a short fake flow without Shopify.  
   - **Shopify** tasks attempt real checkout (needs Playwright, profile, and a buyable dev product).

To stop: **Stop** on the task, or **Stop** on the task group.

---

## 9. Optional — Supabase cloud database

Skip this if demo mode is enough. Use Supabase if you want tasks and profiles stored in the cloud and synced across machines.

### 9.1 Create a Supabase project

1. Go to **https://supabase.com** → sign up / log in
2. Click **New project**
3. Pick an organization, name the project (e.g. `grail-bot`), set a **database password** (save it somewhere safe), choose a region
4. Click **Create new project** and wait until status is healthy

### 9.2 Run the database migration SQL

1. In the left sidebar of Supabase, click **SQL Editor**
2. Click **New query**
3. On your PC, open this file in Cursor:  
   `supabase/migrations/001_initial.sql`
4. **Select all** text in that file (**Ctrl + A**), **Copy** (**Ctrl + C**)
5. Paste into the Supabase SQL editor
6. Click **Run** (or **Ctrl + Enter**)
7. You should see success (no red error). If policies already exist from a previous run, you may need to drop old policies first — use a fresh project for the simplest first install.

### 9.3 Get API keys

1. Supabase → **Project Settings** (gear icon) → **API**
2. Copy:
   - **Project URL** (e.g. `https://abcdefgh.supabase.co`)
   - **anon public** key (under Project API keys)

### 9.4 Create `client/.env` in Cursor

1. In Cursor file tree, right-click the **`client`** folder → **New File**
2. Name the file exactly: `.env`  
   (Some Windows setups hide extensions — the full name should be `.env` with no `.txt`.)
3. Paste (replace with your values):

   ```env
   VITE_SUPABASE_URL=https://abcdefgh.supabase.co
   VITE_SUPABASE_KEY=your-anon-public-key-here
   ```

4. **Save** (**Ctrl + S**)
5. **Restart** `npm run dev` (stop with **Ctrl + C**, start again) so Vite loads the new env vars.

The demo banner should disappear when keys are valid. Sign up / sign in uses real Supabase auth.

More notes: [SUPABASE_SETUP.md](SUPABASE_SETUP.md) and [client/ENV_SETUP.txt](client/ENV_SETUP.txt).

---

## 10. Optional — Environment file reference

| Variable | Where | Purpose |
|----------|--------|---------|
| `VITE_SUPABASE_URL` | `client/.env` | Cloud database URL |
| `VITE_SUPABASE_KEY` | `client/.env` | Supabase anon key (public in client) |
| `GRAIL_SHOPIFY_STORE_URL` | Terminal before Electron | Base store URL for monitor module |
| `GRAIL_TEST_PRODUCT_URL` | Terminal before Electron | Optional default product for smoke tests |
| `GRAIL_VAULT_PASSPHRASE` | Terminal before Electron | Encrypts local vault file (optional in dev) |
| `NODE_ENV=development` | Terminal before Electron | Loads UI from localhost:3000 |

There is **no** committed `.env` in git — you create these locally.

---

## 11. Troubleshooting

| Problem | What to do |
|---------|------------|
| `node` / `npm` not found | Install Node LTS, restart terminal / PC |
| Blank page at localhost:3000 | Check Terminal 1 — is `npm run dev` still running? Any red errors? |
| Port 3000 in use | Close other apps using 3000, or stop old `npm run dev` terminals |
| **Desktop required** toast | You are in browser-only mode; use Electron ([Path B](#7-path-b--build-worker--run-electron)) |
| **Worker not loaded** | From project root: `npm run build:packages`, then `npm run build:electron`, restart Electron |
| Playwright errors on checkout | Run `npx playwright install chromium` from `packages/sites-shopify` |
| Monitor never updates | Confirm product URL is public (no password page), env vars set in **Electron** terminal, **Start monitor** on task group |
| `npm install` EPERM / OneDrive locks | Pause OneDrive sync briefly or move project outside OneDrive |
| PowerShell won't run scripts | For this project you only need `npm` commands; no script execution policy change required |

---

## Quick command cheat sheet (project root)

```powershell
npm install
npm run build:packages
npm test
npm run dev
npm run dev:all
npm run build:electron
$env:NODE_ENV="development"
$env:GRAIL_SHOPIFY_STORE_URL="https://your-store.myshopify.com"
npm run start:electron
```

---

## Related docs

- [ARCHITECTURE.md](ARCHITECTURE.md) — how pieces fit together  
- [MILESTONES.md](MILESTONES.md) — what Phase 4 includes vs later phases  
- [README.md](README.md) — project overview  