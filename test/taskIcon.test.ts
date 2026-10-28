import { describe, it, expect } from 'vitest';
import { taskIconSpec, taskChipText, taskContextValue } from '../src/core/taskIcon';
import type { Task } from '../src/core/tasks';

const t = (over: Partial<Task> = {}): Task => ({
  id: 'T-1', project: '/p', title: 'x', status: 'todo', sessionId: null, dependsOn: [], related: [], chain: null,
  deploy: false, gate: null, question: null, proposal: null, evidence: null, history: [], createdAt: 'a', updatedAt: 'a',
  ...over,
});

describe('taskIconSpec', () => {
  it('question for the user blinks red and beats the status icon', () => {
    const q = t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x' } });
    expect(taskIconSpec(q, true)).toEqual({ codicon: 'circle-filled', color: 'red', blinks: true });
    expect(taskIconSpec(q, false)).toEqual({ codicon: 'circle-outline', color: 'red', blinks: true });
  });

  it('proposal blinks purple even while in progress', () => {
    const p = t({ status: 'doing', proposal: { text: 'p', at: 'x' } });
    expect(taskIconSpec(p, true)).toEqual({ codicon: 'circle-filled', color: 'purple', blinks: true });
  });

  it('plain statuses are static', () => {
    expect(taskIconSpec(t({ status: 'done' }), true)).toEqual({ codicon: 'check', color: 'green', blinks: false });
    expect(taskIconSpec(t({ status: 'doing' }), false)).toEqual({ codicon: 'play', color: 'green', blinks: false });
    expect(taskIconSpec(t({ status: 'review' }), true)).toEqual({ codicon: 'eye', color: 'blue', blinks: false });
    expect(taskIconSpec(t({ status: 'gate', gate: { missing: 'tests' } }), true)).toEqual({ codicon: 'lock', color: 'yellow', blinks: false });
    expect(taskIconSpec(t(), true)).toEqual({ codicon: 'circle-outline', color: null, blinks: false });
  });
});

describe('taskChipText / taskContextValue', () => {
  it('maps every status to a chip text', () => {
    expect(taskChipText('todo')).toBe('pending');
    expect(taskChipText('gate')).toContain('{0}');
    expect(taskChipText('done')).toBe('done');
  });

  it('context value distinguishes answerable tasks and tasks with a session', () => {
    expect(taskContextValue(t({ status: 'blocked', question: { for: 'juan', text: '?', askedAt: 'x' } }))).toBe('task-question');
    expect(taskContextValue(t({ sessionId: 'abc' }))).toBe('task-session');
    expect(taskContextValue(t())).toBe('task');
  });
});
