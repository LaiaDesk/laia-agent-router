import { describe, it, expect } from 'vitest';
import {
  parseBoard,
  emptyBoard,
  taskIndicator,
  boardCounts,
  tasksByProject,
  nextTaskId,
  transition,
  type Task,
  type Board,
} from '../src/core/tasks';

const t = (over: Partial<Task> = {}): Task => ({
  id: 'T-1',
  project: '/p/a',
  title: 'x',
  status: 'todo',
  sessionId: null,
  dependsOn: [],
  related: [],
  chain: null,
  deploy: false,
  gate: null,
  question: null,
  proposal: null,
  evidence: null,
  history: [],
  createdAt: '2026-10-28T00:00:00Z',
  updatedAt: '2026-10-28T00:00:00Z',
  ...over,
});

describe('parseBoard', () => {
  it('returns an empty board for garbage or missing content', () => {
    expect(parseBoard('')).toEqual(emptyBoard());
    expect(parseBoard('{nope')).toEqual(emptyBoard());
    expect(parseBoard('{"version":1}')).toEqual(emptyBoard());
  });

  it('keeps valid tasks, fills defaults, and drops malformed ones', () => {
    const minimal = { id: 'T-2', project: '/p/b', title: 'min', status: 'doing' };
    const b = parseBoard(JSON.stringify({ version: 1, tasks: [t(), { id: 'bad' }, minimal, { ...t(), status: 'weird' }] }));
    expect(b.tasks.map((x) => x.id)).toEqual(['T-1', 'T-2']);
    const m = b.tasks[1]!;
    expect(m.dependsOn).toEqual([]);
    expect(m.question).toBeNull();
    expect(m.history).toEqual([]);
    expect(typeof m.createdAt).toBe('string');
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
    expect(
      taskIndicator(t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x', answer: 'ok', answeredAt: 'y' } })),
    ).toBe('none');
    expect(taskIndicator(t())).toBe('none');
  });
});

describe('boardCounts / tasksByProject / nextTaskId', () => {
  it('counts only questions for juan in forJuan', () => {
    const b: Board = {
      version: 1,
      tasks: [
        t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x' } }),
        t({ id: 'T-2', proposal: { text: 'p', at: 'x' } }),
        t({ id: 'T-3', status: 'doing' }),
        t({ id: 'T-4', status: 'done' }),
      ],
    };
    expect(boardCounts(b)).toEqual({ forJuan: 1, proposals: 1, doing: 1, open: 3 });
  });

  it('groups by project, hides done unless asked, and orders by urgency', () => {
    const b: Board = {
      version: 1,
      tasks: [
        t({ id: 'T-1', status: 'todo' }),
        t({ id: 'T-2', project: '/p/b', status: 'done' }),
        t({ id: 'T-3', status: 'blocked' }),
        t({ id: 'T-4', status: 'doing' }),
      ],
    };
    expect([...tasksByProject(b).keys()]).toEqual(['/p/a']);
    expect(tasksByProject(b).get('/p/a')!.map((x) => x.id)).toEqual(['T-3', 'T-4', 'T-1']);
    expect([...tasksByProject(b, { includeDone: true }).keys()]).toEqual(['/p/a', '/p/b']);
  });

  it('nextTaskId increments the max numeric id', () => {
    expect(nextTaskId({ version: 1, tasks: [t({ id: 'T-7' }), t({ id: 'T-12' })] })).toBe('T-13');
    expect(nextTaskId(emptyBoard())).toBe('T-1');
  });
});

describe('transition', () => {
  it('appends history, bumps updatedAt, and does not mutate the input', () => {
    const before = t();
    const r = transition(before, 'doing', 'tutor', 'launched', '2026-10-28T10:00:00Z');
    expect(r.status).toBe('doing');
    expect(r.history.at(-1)).toEqual(['2026-10-28T10:00:00Z', 'tutor', 'doing', 'launched']);
    expect(r.updatedAt).toBe('2026-10-28T10:00:00Z');
    expect(before.status).toBe('todo');
    expect(before.history).toEqual([]);
  });
});
