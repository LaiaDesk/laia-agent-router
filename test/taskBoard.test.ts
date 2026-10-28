import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TaskBoard, defaultBoardPath } from '../src/core/taskBoard';
import { emptyBoard } from '../src/core/tasks';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'laia-board-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('TaskBoard', () => {
  it('defaultBoardPath ends with .laia/tasks.json', () => {
    expect(defaultBoardPath().endsWith('/.laia/tasks.json')).toBe(true);
  });

  it('reads an empty board when the file does not exist', () => {
    const b = new TaskBoard(join(dir, 'nested', 'tasks.json'));
    expect(b.read()).toEqual(emptyBoard());
  });

  it('write creates the directory and file atomically and returns the new board', () => {
    const path = join(dir, 'nested', 'tasks.json');
    const b = new TaskBoard(path);
    const out = b.write((board) => ({
      ...board,
      tasks: [
        {
          id: 'T-1', project: '/p', title: 'x', status: 'todo', sessionId: null, dependsOn: [], related: [], chain: null,
          deploy: false, gate: null, question: null, proposal: null, evidence: null, history: [], createdAt: 'a', updatedAt: 'a',
        },
      ],
    }));
    expect(out.tasks).toHaveLength(1);
    expect(existsSync(path)).toBe(true);
    expect(JSON.parse(readFileSync(path, 'utf8')).tasks[0].id).toBe('T-1');
    expect(b.read().tasks[0]!.id).toBe('T-1');
  });

  it('picks up external modifications (cache keyed by mtime)', () => {
    const path = join(dir, 'tasks.json');
    writeFileSync(path, JSON.stringify({ version: 1, tasks: [] }));
    const b = new TaskBoard(path);
    expect(b.read().tasks).toHaveLength(0);
    writeFileSync(
      path,
      JSON.stringify({ version: 1, tasks: [{ id: 'T-9', project: '/p', title: 'ext', status: 'doing' }] }),
    );
    const future = new Date(Date.now() + 5000);
    utimesSync(path, future, future);
    expect(b.read().tasks.map((t) => t.id)).toEqual(['T-9']);
  });

  it('write re-reads before mutating so it never clobbers an external change', () => {
    const path = join(dir, 'tasks.json');
    const b = new TaskBoard(path);
    b.read();
    writeFileSync(
      path,
      JSON.stringify({ version: 1, tasks: [{ id: 'T-1', project: '/p', title: 'ext', status: 'todo' }] }),
    );
    const future = new Date(Date.now() + 5000);
    utimesSync(path, future, future);
    const out = b.write((board) => ({ ...board, tasks: [...board.tasks, { ...board.tasks[0]!, id: 'T-2' }] }));
    expect(out.tasks.map((t) => t.id)).toEqual(['T-1', 'T-2']);
  });
});
