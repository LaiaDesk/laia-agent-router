# Laia Agent Router

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/laiadesk.laia-agent-router?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=laiadesk.laia-agent-router)
[![Open VSX](https://img.shields.io/open-vsx/v/laiadesk/laia-agent-router?label=Open%20VSX)](https://open-vsx.org/extension/laiadesk/laia-agent-router)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/laiadesk.laia-agent-router?label=installs)](https://marketplace.visualstudio.com/items?itemName=laiadesk.laia-agent-router)
[![CI](https://github.com/LaiaDesk/laia-agent-router/actions/workflows/ci.yml/badge.svg)](https://github.com/LaiaDesk/laia-agent-router/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/LaiaDesk/laia-agent-router)](LICENSE)

**A live attention router for developers who run many Claude Code sessions at once.**

When you drive several [Claude Code](https://claude.com/claude-code) agents across multiple
projects and windows, the hard part isn't the work — it's knowing **which session needs you right
now**. Laia Agent Router turns your Claude Code history from a static archive into a live control
panel: at a glance you see who is working, who is waiting on you, and who is stuck.

> Built and open-sourced by [LaiaDesk](https://laiadesk.com) as a contribution to the Claude Code
> community. Free and MIT-licensed.

## Why

Modern AI-assisted development is increasingly **multi-agent and multi-project**: you kick off a
task in one repo, switch to another while it runs, review a third. Context gets lost. Laia Agent
Router is for that workflow — the "router of attention" for people juggling many concurrent agents.

## What it does

- **Live status per session** — derived read-only from each session's transcript:
  - 🟢 **working** — the agent is doing something (called a tool, about to respond).
  - 🟡 **your turn** — the agent finished its turn and is waiting on you.
  - 🔴 **blocked** — a tool call has been pending too long (likely a permission prompt or hang).
  - ⚪ **idle** — no recent activity; off the radar.
- **Attention badge & ordering** — the Activity Bar and status bar show how many sessions need you;
  the tree is sorted by urgency (blocked → your turn → working → idle).
- **Chat-style viewer** — read any past session like a conversation, with recaps highlighted.
- **Resume** — relaunch a session in a terminal (`claude --resume`), optionally with full
  permissions. Clicking a session focuses its existing terminal if one is open.
- **Recap timeline & global search** — jump across checkpoints and search every chat.
- **Add project** — scaffold a new project folder, optionally `git init`, a structured `PROJECT.md`,
  and launch an agent — without leaving the editor.
- **Task board** — a global `~/.laia/tasks.json` shared with a "tutor" agent
  ([laia-tutor](https://github.com/LaiaDesk/laia-tutor)): tasks appear under each project with their
  business status (pending / not launched / in progress / in review / blocked / done) next to the live
  state of the session working on them. A red `?` blinks when the tutor escalated a question only you
  can answer (answer it from the context menu); a purple `◆` marks a proposal waiting for the tutor.
  "Add task" from the view title or a project; the status bar counts the questions for you.
- **Bilingual** — English by default, Spanish when VS Code's display language is Spanish (native
  `vscode.l10n`). Contributions for more languages are welcome.

## Principles

- **Your transcripts are the single source of truth, and they are read-only.** The extension never
  rewrites Claude Code's `.jsonl` files. Everything derived (status, archiving) lives in a disposable
  store that can be rebuilt at any time. The only destructive action is an explicit, double-confirmed
  "delete permanently".
- **One name per session, the one Claude Code uses.** Labels are resolved exactly like `/resume`
  does (agent name → `/rename` title → `custom-title.json` sidecar → AI title → summary → first
  message). "Rename" writes what `/rename` writes (appended `custom-title` + `agent-name` events plus the sidecar)
  and, if the session is live in one of our terminals, sends `/rename` so claude.ai updates at once.
  That append is the single, deliberate exception to read-only.

## Requirements

- VS Code `^1.85.0`
- [Claude Code](https://claude.com/claude-code) installed, with sessions under `~/.claude/projects/`.

## Install

**From the VS Code Marketplace** — search for **"Laia Agent Router"** in the Extensions view, or:

```bash
code --install-extension laiadesk.laia-agent-router
```

**From Open VSX** (Cursor, Windsurf, VSCodium, Gitpod, …) — search for **"Laia Agent Router"**, or
install the `.vsix` from the [latest release](https://github.com/LaiaDesk/laia-agent-router/releases).

**From source:**

```bash
npm install
npm run build           # bundle to dist/extension.cjs
npx @vscode/vsce package --allow-missing-repository   # produces a .vsix
code --install-extension laia-agent-router-*.vsix
```

After installing, reload VS Code. The **Laia Agent Router** view appears in the Activity Bar.

## Development

```bash
npm test         # vitest (pure core logic is fully tested)
npm run typecheck
npm run build
```

The codebase separates **pure, testable core** (`src/core/*`: catalog, parser, live-state engine,
project scaffolding) from a **thin VS Code layer** (`src/extension.ts`, `src/ui/*`). New behavior
is developed test-first.

## Contributing

Contributions are very welcome — this is meant to grow with the community. See
[CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md). Open an issue to
discuss an idea, or send a pull request from a fork.

## License

[MIT](LICENSE) © LaiaDesk
