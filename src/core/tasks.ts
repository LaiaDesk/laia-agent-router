/**
 * Task board model — pure, no filesystem.
 *
 * The board (`~/.laia/tasks.json`) is the single source of truth for the BUSINESS state of a task
 * (pending → in progress → review → done). It is written by the tutor (a Claude Code session) and by
 * the user through the extension. The LIVE state of the agent working on it still comes, read-only,
 * from the transcript (see state.ts); the two layers are never mixed.
 */

export type TaskStatus = 'todo' | 'gate' | 'doing' | 'review' | 'blocked' | 'done';

export const STATUSES: readonly TaskStatus[] = ['todo', 'gate', 'doing', 'review', 'blocked', 'done'];

export interface TaskQuestion {
  /** Who must answer: the user ('juan') or the tutor. */
  for: 'juan' | 'tutor';
  text: string;
  askedAt: string;
  answer?: string;
  answeredAt?: string;
}

export interface Task {
  id: string;
  /** Absolute cwd of the project the task belongs to. */
  project: string;
  title: string;
  status: TaskStatus;
  /** Claude Code session working on it (null until launched). */
  sessionId: string | null;
  dependsOn: string[];
  /** Other project cwds this task affects. */
  related: string[];
  /** Tasks sharing a chain are one deploy unit: never deployed half-way. */
  chain: string | null;
  deploy: boolean;
  /** Why the launch gate refused it (status 'gate'). */
  gate: { missing: string } | null;
  question: TaskQuestion | null;
  /** The agent has something to propose; the tutor reads it first. */
  proposal: { text: string; at: string } | null;
  evidence: string | null;
  /** Append-only: [timestamp, who, status, note]. */
  history: [string, string, TaskStatus, string | null][];
  createdAt: string;
  updatedAt: string;
}

export interface Board {
  version: 1;
  tasks: Task[];
}

export function emptyBoard(): Board {
  return { version: 1, tasks: [] };
}

function str(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/** Normalise a raw object into a Task, or null if it lacks the required fields. */
export function toTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = str(r.id);
  const project = str(r.project);
  const title = str(r.title);
  const status = str(r.status) as TaskStatus | null;
  if (!id || !project || !title || !status || !STATUSES.includes(status)) return null;

  const q = r.question && typeof r.question === 'object' ? (r.question as Record<string, unknown>) : null;
  const question: TaskQuestion | null =
    q && (q.for === 'juan' || q.for === 'tutor') && typeof q.text === 'string'
      ? {
          for: q.for,
          text: q.text,
          askedAt: str(q.askedAt) ?? '',
          ...(typeof q.answer === 'string' ? { answer: q.answer } : {}),
          ...(typeof q.answeredAt === 'string' ? { answeredAt: q.answeredAt } : {}),
        }
      : null;

  const p = r.proposal && typeof r.proposal === 'object' ? (r.proposal as Record<string, unknown>) : null;
  const proposal = p && typeof p.text === 'string' ? { text: p.text, at: str(p.at) ?? '' } : null;

  const g = r.gate && typeof r.gate === 'object' ? (r.gate as Record<string, unknown>) : null;
  const gate = g && typeof g.missing === 'string' ? { missing: g.missing } : null;

  const history: Task['history'] = Array.isArray(r.history)
    ? r.history
        .filter((h): h is unknown[] => Array.isArray(h) && h.length >= 3)
        .map((h) => [String(h[0]), String(h[1]), h[2] as TaskStatus, h[3] == null ? null : String(h[3])])
    : [];

  const now = new Date().toISOString();
  return {
    id,
    project,
    title,
    status,
    sessionId: str(r.sessionId),
    dependsOn: strArray(r.dependsOn),
    related: strArray(r.related),
    chain: str(r.chain),
    deploy: r.deploy === true,
    gate,
    question,
    proposal,
    evidence: str(r.evidence),
    history,
    createdAt: str(r.createdAt) ?? now,
    updatedAt: str(r.updatedAt) ?? str(r.createdAt) ?? now,
  };
}

/** Tolerant parse: garbage, missing or partial content → empty board; malformed tasks are dropped. */
export function parseBoard(text: string): Board {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return emptyBoard();
  }
  if (!raw || typeof raw !== 'object') return emptyBoard();
  const list = (raw as { tasks?: unknown }).tasks;
  if (!Array.isArray(list)) return emptyBoard();
  const tasks: Task[] = [];
  for (const item of list) {
    const t = toTask(item);
    if (t) tasks.push(t);
  }
  return { version: 1, tasks };
}

export function serializeBoard(b: Board): string {
  return JSON.stringify(b, null, 2) + '\n';
}

export type Indicator = 'question' | 'proposal' | 'none';

/**
 * What blinks on the task:
 *  - 'question' (red ?): the tutor escalated a question to the user and it is unanswered.
 *  - 'proposal' (purple ◆): the agent proposed something or asked the tutor; the tutor reads first.
 */
export function taskIndicator(t: Task): Indicator {
  const q = t.question;
  const unanswered = !!q && q.answer === undefined;
  if (t.status === 'blocked' && unanswered && q.for === 'juan') return 'question';
  if (t.proposal) return 'proposal';
  if (unanswered && q.for === 'tutor') return 'proposal';
  return 'none';
}

export function isOpen(t: Task): boolean {
  return t.status !== 'done';
}

export function boardCounts(b: Board): { forJuan: number; proposals: number; doing: number; open: number } {
  let forJuan = 0;
  let proposals = 0;
  let doing = 0;
  let open = 0;
  for (const t of b.tasks) {
    if (isOpen(t)) open++;
    if (t.status === 'doing') doing++;
    const ind = taskIndicator(t);
    if (ind === 'question') forJuan++;
    if (ind === 'proposal') proposals++;
  }
  return { forJuan, proposals, doing, open };
}

/** Urgency order inside a project: what needs someone first. */
const STATUS_ORDER: Record<TaskStatus, number> = { blocked: 0, review: 1, doing: 2, gate: 3, todo: 4, done: 5 };

function taskNumber(id: string): number {
  const m = /(\d+)\s*$/.exec(id);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || taskNumber(a.id) - taskNumber(b.id));
}

/** Tasks grouped by project cwd (insertion order of first appearance), each group sorted by urgency. */
export function tasksByProject(b: Board, opts: { includeDone?: boolean } = {}): Map<string, Task[]> {
  const out = new Map<string, Task[]>();
  for (const t of b.tasks) {
    if (!opts.includeDone && t.status === 'done') continue;
    const list = out.get(t.project) ?? [];
    list.push(t);
    out.set(t.project, list);
  }
  for (const [k, v] of out) out.set(k, sortTasks(v));
  return out;
}

export function nextTaskId(b: Board): string {
  let max = 0;
  for (const t of b.tasks) {
    const n = taskNumber(t.id);
    if (Number.isFinite(n) && n !== Number.MAX_SAFE_INTEGER && n > max) max = n;
  }
  return `T-${max + 1}`;
}

/** Immutable status change with history entry. */
export function transition(t: Task, status: TaskStatus, who: string, note: string | null, now: string): Task {
  return {
    ...t,
    status,
    history: [...t.history, [now, who, status, note]],
    updatedAt: now,
  };
}
