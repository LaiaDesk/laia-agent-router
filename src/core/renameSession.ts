/**
 * Renaming a session the way `/rename` does: appending a `custom-title` event to the
 * transcript. Claude Code keeps titles as "last wins", so an appended event becomes the
 * name shown in `/resume` (and in our tree via the parser), with no store label involved.
 */

export function titleEventLine(sessionId: string, title: string): string {
  return JSON.stringify({ type: 'custom-title', customTitle: title, sessionId }) + '\n';
}
