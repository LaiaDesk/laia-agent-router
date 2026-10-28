/**
 * Pure decision of how a task node looks. The VS Code layer maps the result to ThemeIcon/ThemeColor.
 *
 * Two layers never mixed: the INDICATOR (red "?" = a question only the user can answer; purple
 * "◆" = the agent proposed something or asked the tutor) blinks like the session attention dots;
 * the STATUS (pending / not launched / in progress / in review / blocked / done) is a static icon.
 */

import { taskIndicator, type Task, type TaskStatus } from './tasks';

export interface TaskIconSpec {
  codicon: string;
  color: 'red' | 'purple' | 'green' | 'blue' | 'yellow' | null;
  /** True when the node must be refreshed on each blink tick. */
  blinks: boolean;
}

export function taskIconSpec(task: Task, blinkOn: boolean): TaskIconSpec {
  const ind = taskIndicator(task);
  const dot = blinkOn ? 'circle-filled' : 'circle-outline';
  if (ind === 'question') return { codicon: dot, color: 'red', blinks: true };
  if (ind === 'proposal') return { codicon: dot, color: 'purple', blinks: true };
  switch (task.status) {
    case 'done':
      return { codicon: 'check', color: 'green', blinks: false };
    case 'doing':
      return { codicon: 'play', color: 'green', blinks: false };
    case 'review':
      return { codicon: 'eye', color: 'blue', blinks: false };
    case 'blocked':
      return { codicon: 'circle-filled', color: 'red', blinks: false };
    case 'gate':
      return { codicon: 'lock', color: 'yellow', blinks: false };
    default:
      return { codicon: 'circle-outline', color: null, blinks: false };
  }
}

/**
 * English chip text per status; it doubles as the l10n key (the Spanish bundle translates it).
 * `gate` carries the missing item: "not launched · missing {0}".
 */
export function taskChipText(status: TaskStatus): string {
  switch (status) {
    case 'todo':
      return 'pending';
    case 'gate':
      return 'not launched · missing {0}';
    case 'doing':
      return 'in progress';
    case 'review':
      return 'in review';
    case 'blocked':
      return 'blocked';
    case 'done':
      return 'done';
  }
}

/** Context value used by package.json menus: task | task-question | task-session. */
export function taskContextValue(task: Task): string {
  if (taskIndicator(task) === 'question') return 'task-question';
  if (task.sessionId) return 'task-session';
  return 'task';
}
