/**
 * Pure helpers for naming and re-finding a session's terminal.
 *
 * Why: the terminal used to be named with the session LABEL only. That label changes over the
 * session's life (first message → AI title → `/rename` → own label), so after a window reload
 * (where the extension loses its Terminal references) the old terminal was no longer recognised
 * and "Resume" opened a second one. Embedding the short session id gives a stable identity.
 */

const PREFIX = 'Laia · ';

export function shortId(sessionId: string): string {
  return sessionId.slice(0, 8);
}

/** `Laia · <label> · <id8>` — the id suffix is what we match on later. */
export function terminalName(label: string, sessionId: string): string {
  return `${PREFIX}${label} · ${shortId(sessionId)}`;
}

/**
 * Does a terminal name belong to this session? Matches the id suffix; as a fallback, adopts a
 * legacy terminal named with the exact current label (pre-id format) when `label` is given.
 */
export function terminalMatchesSession(name: string, sessionId: string, label?: string): boolean {
  if (!name.startsWith(PREFIX)) return false;
  if (name.endsWith(` · ${shortId(sessionId)}`)) return true;
  return label !== undefined && name === `${PREFIX}${label}`;
}

/** Index of the terminal (by name) that belongs to the session, or -1. */
export function pickSessionTerminal(names: string[], sessionId: string, label?: string): number {
  return names.findIndex((n) => terminalMatchesSession(n, sessionId, label));
}
