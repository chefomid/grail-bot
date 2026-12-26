# Grail Bot — start here (no coding experience needed)

You are the **business owner**. You do not need to learn to code. You use **Cursor** and talk to the **AI agent** like a teammate. The agent writes and changes the app; you decide **what** the business should do.

**Repo:** [github.com/chefomid/grail-bot](https://github.com/chefomid/grail-bot)

---

## One-time setup on your computer

1. Install **Cursor** from [cursor.com](https://cursor.com).
2. Install **Node.js LTS** from [nodejs.org](https://nodejs.org) (click the big green **LTS** button, run the installer, restart the computer if asked).
3. Open **Cursor** → **File → Open Folder** → choose the folder where you will keep the project (e.g. `Documents\grail-bot`).

### First message to paste into Cursor Agent (Chat)

Copy everything inside the box below into a **new Agent chat** (replace nothing unless your folder name is different):

```
I am the business owner of Grail Bot. I have no coding experience.

1. Read AGENTS.md in this repo and follow it for this whole project.
2. Clone https://github.com/chefomid/grail-bot if this folder is empty, or confirm we are in the grail-bot repo.
3. Walk me through SETUP.md Path A only (demo in the browser) one step at a time. Wait for me to say "done" or "next" before each step.
4. Do not change any code until I ask for a feature or fix.
```

After demo mode works, ask the agent:

```
When I am ready for the full desktop app, walk me through SETUP.md Path B: set optional Shopify env vars, then run npm run dev:all — one step at a time.
```

---

## How to work with your agent day to day

| You want… | Say something like… |
|-----------|---------------------|
| A new button or screen | “Add a page that shows …” |
| Change wording | “On Tasks page, change the text … to …” |
| Business rule | “When stock is detected, wait 2 seconds before checkout.” |
| Try an idea | “Can we add …? Tell me pros/cons in plain English first.” |
| Something broke | “The app was working; after the last change, X happens. Fix it without changing unrelated stuff.” |
| Undo a bad idea | “Revert the last change to …” |

**You do not need to know file names or programming words.** Describe what you see on screen and what you want customers or operators to experience.

---

## What you should never paste into chat

- Real credit card numbers (use Shopify test cards only)
- Supabase **service role** keys or private API secrets
- Store admin passwords
- `.env` file contents in chat (the agent can tell you *where* to put keys locally)

---

## If the agent goes too fast

Say:

```
Stop. Explain what you are about to change in plain English. Wait for my OK before editing files.
```

---

## More detail for the agent (not for you to memorize)

The AI reads **[AGENTS.md](AGENTS.md)** — rules for supervising development and keeping the app stable while you own the product decisions.