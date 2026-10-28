/**
 * Pure decision of which icon represents a session state. The VS Code layer maps the result to a
 * ThemeIcon + ThemeColor. Kept here (no vscode import) so the rules are testable.
 *
 * `working` ALWAYS spins (green arrows) — including the focused/open session, because that is
 * exactly where you want to see Claude actively working. Only the "attention" states (awaiting /
 * blocked) honour `frozen`: a focused topic stays solid instead of blinking, so it does not flash
 * at you while you are already looking at it.
 */

import type { SessionState } from './state';

export interface IconSpec {
  /** Codicon id, including the `~spin` modifier when it should animate. */
  codicon: string;
  /** Chart colour, or null for the neutral (idle/archived) look. */
  color: 'green' | 'yellow' | 'red' | null;
}

export function stateIconSpec(
  state: SessionState,
  opts: { blinkOn: boolean; frozen: boolean; archived: boolean },
): IconSpec {
  if (opts.archived) return { codicon: 'archive', color: null };
  const solid = opts.frozen || opts.blinkOn;
  switch (state) {
    case 'working':
      return { codicon: 'sync~spin', color: 'green' };
    case 'awaiting':
      return { codicon: solid ? 'circle-filled' : 'circle-outline', color: 'yellow' };
    case 'blocked':
      return { codicon: solid ? 'circle-filled' : 'circle-outline', color: 'red' };
    default:
      return { codicon: 'circle-outline', color: null };
  }
}
