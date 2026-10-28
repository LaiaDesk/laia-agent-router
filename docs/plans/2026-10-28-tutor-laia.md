# Tutor Laia Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A global task board shared by the VS Code extension (shows it) and a "tutor" Claude Code session (runs it): the tutor launches one agent per task in its project, answers agents, verifies and closes, and surfaces to Juan Carlos only the questions that are his.

**Architecture:** Three pieces. (1) `~/.laia/tasks.json` is the single source of truth for tasks (business state); transcripts stay read-only and give the live state. (2) The extension reads the board, lists tasks under each project with chips + indicators, and offers "add task" / "answer". (3) The tutor is a normal Claude Code session in `~/NexoSmart-repo/laia-tutor` with a CLAUDE.md (reasoning rules) and a zero-dependency Node CLI `laia-tutor` for the deterministic parts (board writes, launching `claude -p --session-id` in a project, resuming with an answer).

**Tech Stack:** TypeScript + vitest (extension, existing), Node 20 ESM script with no deps (CLI), Claude Code CLI 2.1.3xx (`-p`, `--session-id`, `--resume`, `--output-format json`).

**Design reference:** https://claude.ai/artifact/Mg8ZbKeKYELmvGvbi1Ekzg (sections 0–9).

**Decisions (28-oct-2026):** board global; tutor closes; only Juan's questions reach Juan; tutor lives in `~/NexoSmart-repo/laia-tutor`; no fixed parallel cap (tutor decides; hard rule = one agent per folder); closure reasoned by tutor, else left red; **chains**: dependent tasks (`chain` id) are one deploy unit, never deployed half-way; a deploy task requires verification after and a rollback step in the brief.

---

## Board schema (`~/.laia/tasks.json`)

```json
{
  "version": 1,
  "tasks": [
    {
      "id": "T-1",
      "project": "/Users/juancarlosrodriguez/LaiaDesk_repo/LaiaDesk",
      "title": "Paginar /api/leads",
      "status": "doing",
      "sessionId": "uuid-or-null",
      "dependsOn": [],
      "related": ["/Users/juancarlosrodriguez/LaiaDesk_repo/LaiaDesk-social-multicuenta"],
      "chain": "leads-pagination",
      "deploy": false,
      "gate": null,
      "question": null,
      "proposal": null,
      "evidence": null,
      "history": [["2026-10-28T09:00:00Z", "juan", "todo", null]],
      "createdAt": "2026-10-28T09:00:00Z",
      "updatedAt": "2026-10-28T09:05:00Z"
    }
  ]
}
```

- `status`: `todo` | `gate` (not launched, `gate.missing` says why) | `doing` | `review` | `blocked` (question for Juan) | `done`.
- `question`: `{ "for": "juan" | "tutor", "text", "askedAt", "answer"?, "answeredAt"? }`.
- `proposal`: `{ "text", "at" }` — agent has something to propose; tutor reads first (purple ◆).
- `history`: `[ts, who, status, note]`, append-only.

Indicators (extension): red `?` = `status === 'blocked'` and `question.for === 'juan'` without answer; purple `◆` = `proposal` present or `question.for === 'tutor'` unanswered. Status bar counts only red.

---

### Task 1: Pure board model (`src/core/tasks.ts`)

**Files:**
- Create: `src/core/tasks.ts`
- Test: `test/tasks.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { parseBoard, emptyBoard, taskIndicator, boardCounts, tasksByProject, nextTaskId, transition } from '../src/core/tasks';

const t = (over: Partial<any> = {}) => ({
  id: 'T-1', project: '/p/a', title: 'x', status: 'todo', sessionId: null, dependsOn: [], related: [],
  chain: null, deploy: false, gate: null, question: null, proposal: null, evidence: null,
  history: [], createdAt: '2026-10-28T00:00:00Z', updatedAt: '2026-10-28T00:00:00Z', ...over,
});

describe('parseBoard', () => {
  it('returns an empty board for garbage or missing content', () => {
    expect(parseBoard('')).toEqual(emptyBoard());
    expect(parseBoard('{nope')).toEqual(emptyBoard());
    expect(parseBoard('{"version":1}')).toEqual(emptyBoard());
  });
  it('keeps valid tasks and drops malformed ones', () => {
    const b = parseBoard(JSON.stringify({ version: 1, tasks: [t(), { id: 'bad' }] }));
    expect(b.tasks.map((x) => x.id)).toEqual(['T-1']);
  });
});

describe('taskIndicator', () => {
  it('red question when blocked with an unanswered question for juan', () => {
    expect(taskIndicator(t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x' } }))).toBe('question');
  });
  it('purple proposal when the agent proposes or asks the tutor', () => {
    expect(taskIndicator(t({ status: 'doing', proposal: { text: 'p', at: 'x' } }))).toBe('proposal');
    expect(taskIndicator(t({ status: 'doing', question: { for: 'tutor', text: '?', askedAt: 'x' } }))).toBe('proposal');
  });
  it('none once answered or when nothing pends', () => {
    expect(taskIndicator(t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x', answer: 'ok', answeredAt: 'y' } }))).toBe('none');
    expect(taskIndicator(t())).toBe('none');
  });
});

describe('boardCounts / tasksByProject / nextTaskId', () => {
  it('counts only questions for juan in forJuan', () => {
    const b = { version: 1, tasks: [t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x' } }), t({ id: 'T-2', proposal: { text: 'p', at: 'x' } }), t({ id: 'T-3', status: 'doing' })] };
    expect(boardCounts(b)).toEqual({ forJuan: 1, proposals: 1, doing: 1, open: 3 });
  });
  it('groups by project and hides done unless asked', () => {
    const b = { version: 1, tasks: [t(), t({ id: 'T-2', project: '/p/b', status: 'done' })] };
    expect([...tasksByProject(b).keys()]).toEqual(['/p/a']);
    expect([...tasksByProject(b, { includeDone: true }).keys()]).toEqual(['/p/a', '/p/b']);
  });
  it('nextTaskId increments the max numeric id', () => {
    expect(nextTaskId({ version: 1, tasks: [t({ id: 'T-7' }), t({ id: 'T-12' })] })).toBe('T-13');
    expect(nextTaskId(emptyBoard())).toBe('T-1');
  });
});

describe('transition', () => {
  it('appends history and bumps updatedAt', () => {
    const r = transition(t(), 'doing', 'tutor', 'launched', '2026-10-28T10:00:00Z');
    expect(r.status).toBe('doing');
    expect(r.history.at(-1)).toEqual(['2026-10-28T10:00:00Z', 'tutor', 'doing', 'launched']);
    expect(r.updatedAt).toBe('2026-10-28T10:00:00Z');
  });
  it('answering a question clears blocked back to doing', () => {
    const r = transition(t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x' } }), 'doing', 'juan', 'answer: 100', '2026-10-28T10:00:00Z');
    expect(r.status).toBe('doing');
  });
});
```

**Step 2: Run** `npx vitest run test/tasks.test.ts` → FAIL (module not found).

**Step 3: Implement** `src/core/tasks.ts` — pure, no fs:

```ts
export type TaskStatus = 'todo' | 'gate' | 'doing' | 'review' | 'blocked' | 'done';
export interface TaskQuestion { for: 'juan' | 'tutor'; text: string; askedAt: string; answer?: string; answeredAt?: string }
export interface Task { id: string; project: string; title: string; status: TaskStatus; sessionId: string | null;
  dependsOn: string[]; related: string[]; chain: string | null; deploy: boolean; gate: { missing: string } | null;
  question: TaskQuestion | null; proposal: { text: string; at: string } | null; evidence: string | null;
  history: [string, string, TaskStatus, string | null][]; createdAt: string; updatedAt: string }
export interface Board { version: 1; tasks: Task[] }
export const STATUSES: TaskStatus[] = ['todo','gate','doing','review','blocked','done'];
export function emptyBoard(): Board { return { version: 1, tasks: [] }; }
export function parseBoard(text: string): Board { /* JSON.parse in try; keep tasks passing isTask */ }
export function isTask(x: unknown): x is Task { /* id string, project string, title string, status in STATUSES; fill defaults for optional arrays/nulls */ }
export type Indicator = 'question' | 'proposal' | 'none';
export function taskIndicator(t: Task): Indicator { ... }
export function boardCounts(b: Board): { forJuan: number; proposals: number; doing: number; open: number } { ... }
export function tasksByProject(b: Board, opts: { includeDone?: boolean } = {}): Map<string, Task[]> { /* insertion order by first appearance; sort tasks: blocked, review, doing, gate, todo, done; then id */ }
export function nextTaskId(b: Board): string { ... }
export function transition(t: Task, status: TaskStatus, who: string, note: string | null, now: string): Task { /* immutable copy */ }
```

**Step 4: Run** → PASS. **Step 5: Commit** `feat(tasks): pure board model`.

---

### Task 2: Board file access with cache (`src/core/taskBoard.ts`)

**Files:** Create `src/core/taskBoard.ts`; Test `test/taskBoard.test.ts` (uses a temp dir).

- `defaultBoardPath()` → `~/.laia/tasks.json`.
- `class TaskBoard { constructor(path); read(): Board (mtime cache); write(mutator: (b: Board) => Board): Board (re-read, apply, atomic write via tmp + rename, mkdir -p) }`.
- Tests: read missing file → empty; write creates dir/file; concurrent-style: read after external modification picks up change (mtime).
- Commit `feat(tasks): board file with atomic writes`.

---

### Task 3: Tasks in the tree (`src/ui/tree.ts`, `src/extension.ts`)

**Files:** Modify `src/ui/tree.ts` (TreeNode gets `{ kind: 'task', task, project? }`), `src/extension.ts` (board instance, watcher, commands), `package.json` (commands + menus + l10n), `l10n/bundle.l10n.es.json`, `package.nls*.json`.

- Project node children: tasks first (from `tasksByProject`, matched by `task.project === detail.cwd` of the project's newest session; projects that only exist on the board but have no sessions appear as project nodes too), then sessions.
- Task item: label `[T-12] title`; description = status chip text (es: pendiente / sin lanzar · falta X / en curso / en revisión / bloqueada / hecha); icon: ThemeIcon by indicator: `question` → `circle-filled` red (blinking like awaiting), `proposal` → `circle-filled` purple (`charts.purple`), else by status (`done` → `check` green, `doing` → `play`, `review` → `eye`, `gate` → `lock`, `todo` → `circle-outline`). contextValue `task` / `task-question`.
- Click on task: if `sessionId` → openSession of that session (reuse); else show task detail quick-pick.
- Commands: `laiaChats.addTask` (project pick from tree projects + roots `~/LaiaDesk_repo`, `~/NexoSmart-repo`, `/Applications/XAMPP/xamppfiles/htdocs` subfolders; title input) → appends `todo` with who=`juan`; `laiaChats.answerTask` (input box, writes `question.answer`, transition to `doing`, who=`juan`); `laiaChats.setTaskStatus` (quick pick); `laiaChats.openBoard` (opens tasks.json).
- Status bar: prepend `? N` (red) when `forJuan > 0`; counts in tooltip.
- Watcher: `fs.watch` on `~/.laia` dir (create if missing) → `tree.reload()` debounced 300ms.
- Pure helpers tested: `taskChipText(status, gate, lang)`, `taskIconSpec(task)` in `src/core/taskIcon.ts` + `test/taskIcon.test.ts`.
- Commit `feat(tasks): board in the tree, add/answer commands, red counter`.

---

### Task 4: Tutor CLI (`~/NexoSmart-repo/laia-tutor/bin/laia-tutor.mjs`)

**Files:** Create `~/NexoSmart-repo/laia-tutor/{bin/laia-tutor.mjs, package.json, README.md, test/cli.test.mjs}` (node:test, no deps).

Commands (all print JSON, exit 0/1):
- `board list [--status s] [--project p]`
- `board add --project P --title T [--depends T-1,T-2] [--related P2] [--chain c] [--deploy]` (who=juan)
- `board set T-12 --status doing|review|blocked|done|gate [--note n] [--missing m] [--who tutor]`
- `board ask T-12 --for juan|tutor --text "…"` → sets question, status `blocked` when for=juan
- `board answer T-12 --text "…"` → fills answer, status `doing`
- `board propose T-12 --text "…"` / `board clear-proposal T-12`
- `board evidence T-12 --text "…"`
- `launch T-12 --brief brief.md [--model m]` → requires status `todo`/`gate`, no other `doing` task in same project (hard rule), deps `done`; generates uuid, spawns `claude -p --session-id <uuid> --output-format json --dangerously-skip-permissions --model <m>` in `task.project` with brief on stdin, detached, stdout to `~/.laia/runs/T-12.<n>.json`, stderr to `.log`; records sessionId, status `doing`, note `launched`. Prints `{sessionId, pid, out}`.
- `resume T-12 --text "…"` → `claude -p --resume <sessionId> …` same way (tutor answers / returns with feedback).
- `status T-12` → board entry + whether run process is alive (pid file) + last result JSON if finished (`result`, `is_error`, `session_id`).
- `chain <chainId>` → tasks in chain with statuses; `deployable: true` only if all non-deploy tasks `done`.

Tests (node:test): board ops on a temp `LAIA_HOME`; `launch` with `LAIA_TUTOR_CLAUDE=/path/to/fake-claude.sh` that echoes JSON; hard-rule refusal when another doing task exists in the same project.

Commit (laia-tutor is a new git repo) `feat: laia-tutor CLI`.

---

### Task 5: Tutor brain (`~/NexoSmart-repo/laia-tutor/CLAUDE.md`, `map.json`, `agents/*.md`)

**Files:** Create `CLAUDE.md`, `map.json`, `agents/laiadesk-core.md`, `agents/laiadesk-satellites.md`, `agents/nexosmart.md`, `agents/general.md`, `BRIEF-TEMPLATE.md`.

CLAUDE.md contents (Spanish): identity (Tutor Laia); the three roots and how to treat each (section 0); the launch gate (8 checks, section 4c) → `board set --status gate --missing`; brief template (section 5b) and how to launch (`laia-tutor launch`); hard rule one agent per folder; parallel decision by context; chain/deploy rules (never deploy a chain half-way; deploy task brief includes verification + rollback; deploy = irreversible → requires Juan's ok via `board ask --for juan` unless the task text already authorises it); closure reasoning (evidence present, tests green, diff reviewed by reading `git diff` in the project; if any doubt → `board ask --for juan` and leave red); communication protocol with agents (the brief tells the agent to end its run with a JSON block `{"status":"review"|"question"|"proposal", "text":…, "evidence":…}`; tutor parses `result` from the run file and updates the board); loop: each pass = read board → gate pending → launch → check runs → review → close/ask → update `map.json` with new links learned; what to ask Juan vs decide alone (section 7); language rules from playbook.

`map.json` initial content derived from `ANALYSIS_LAIADESK_SATELLITE_SERVICES.md` (section "Patrón de Integración"): Core exposes Sanctum/SSO, leads/deals/appointments, events/calendar, webhook receivers; per satellite consume/emit as in the diagram.

Commit `feat: tutor brain, map and agent profiles`.

---

### Task 6: Agent-side protocol in the brief + end-to-end dry run

- `BRIEF-TEMPLATE.md` includes the closing instruction: "Termina tu ejecución con un bloque ```json … ``` con status review|question|proposal".
- Dry run: create a throwaway project `~/NexoSmart-repo/laia-tutor/sandbox/` with a tiny script + test; `board add`; run the gate by hand; `launch` with `--model haiku`; wait; `status`; confirm the extension shows `[T-1]` under the sandbox project with the live dot; `resume` with an answer; close with `board set done`. Record what worked in README.
- Commit `docs: e2e dry run`.

---

### Task 7: Package and install the extension

- `npm test && npm run typecheck && npm run build && npx @vscode/vsce package --allow-missing-repository`, then `code --install-extension … --force`. Update README (tasks section). Commit `docs(readme): task board`.
