/**
 * Build a read-only digest of several sessions to seed a new one. Pure and deterministic — no LLM.
 * Preferred source is the `recap:` checkpoints the parser extracts; since almost no transcript has
 * them, we fall back to the thread's goal (first user message) and latest state (last assistant
 * message) so the digest is still useful. The user can edit the result freely before using it.
 */

export interface ThreadDigest {
  label: string;
  project?: string;
  ts?: string | null;
  recaps: { text: string }[];
  /** Fallback content when the thread has no recap markers (almost all of them). */
  firstMessage?: string;
  lastMessage?: string;
  messageCount?: number;
}

export function buildThreadSummary(threads: ThreadDigest[]): string {
  const parts: string[] = [
    `# Summary of ${threads.length} thread(s)`,
    '',
    '> Consolidated by Laia Agent Router (no LLM): recap checkpoints when present, otherwise the goal and latest state of each thread. Read-only digest — edit freely.',
    '',
  ];
  for (const t of threads) {
    const heading = t.project ? `## ${t.label} — ${t.project}` : `## ${t.label}`;
    parts.push(heading);
    if (t.ts) parts.push(`*Last activity: ${t.ts}*`, '');
    if (t.recaps.length) {
      for (const r of t.recaps) parts.push(`- ${r.text}`);
    } else if (t.firstMessage || t.lastMessage) {
      if (t.firstMessage) parts.push(`- **Goal:** ${t.firstMessage}`);
      if (t.lastMessage) parts.push(`- **Latest:** ${t.lastMessage}`);
      if (t.messageCount) parts.push(`- *(${t.messageCount} messages, no recap markers)*`);
    } else {
      parts.push('- _(no recaps captured)_');
    }
    parts.push('');
  }
  return parts.join('\n');
}
