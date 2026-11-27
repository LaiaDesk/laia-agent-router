/**
 * Session title the way Claude Code stores it (verified in binary 2.1.332).
 *
 * `/rename` appends `{"type":"custom-title",…}` AND `{"type":"agent-name",…}` to the transcript
 * and writes a sidecar `<project dir>/<sessionId>/custom-title.json`. When listing
 * sessions it resolves the custom title as: last `custom-title` event in the transcript → sidecar →
 * (older event). A live session mirrors the title to claude.ai; a closed one does so on next resume.
 *
 * Renaming from the extension replicates exactly that, so the name is the same in the panel, in
 * `/resume` and in claude.ai. This is the ONE deliberate exception to "transcripts are read-only":
 * append-only, only on an explicit rename by the user, same format Claude Code writes itself.
 */

import { existsSync, appendFileSync, mkdirSync, readFileSync, statSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function sidecarPath(transcriptPath: string, sessionId: string): string {
  return join(dirname(transcriptPath), sessionId, 'custom-title.json');
}

/** Title from a sidecar's JSON, trimmed; null for junk, empty or missing. */
export function parseSidecar(text: string): string | null {
  try {
    const v = JSON.parse(text) as { customTitle?: unknown };
    return typeof v.customTitle === 'string' && v.customTitle.trim() ? v.customTitle.trim() : null;
  } catch {
    return null;
  }
}

/**
 * The two transcript events `/rename` appends. Claude Code's label is
 * `agentName || customTitle || aiTitle || …` and both its own `/rename` and its automatic
 * naming also set `agent-name`, so a `custom-title` alone never wins once a session has one.
 */
export function renameEventLine(title: string, sessionId: string): string {
  return (
    JSON.stringify({ type: 'custom-title', customTitle: title, sessionId }) + '\n' +
    JSON.stringify({ type: 'agent-name', agentName: title, sessionId }) + '\n'
  );
}

export function sidecarJson(title: string, nowIso: string): string {
  return JSON.stringify({ customTitle: title, by: 'host', at: nowIso });
}

const cache = new Map<string, { mtimeMs: number; title: string | null }>();

/** Sidecar title, cached by the sidecar's mtime (a stat per lookup; no parse unless it changed). */
export function readSidecarTitle(transcriptPath: string, sessionId: string): string | null {
  const p = sidecarPath(transcriptPath, sessionId);
  let mtimeMs: number;
  try {
    mtimeMs = statSync(p).mtimeMs;
  } catch {
    cache.delete(p);
    return null;
  }
  const hit = cache.get(p);
  if (hit && hit.mtimeMs === mtimeMs) return hit.title;
  let title: string | null = null;
  try {
    title = parseSidecar(readFileSync(p, 'utf8'));
  } catch {
    title = null;
  }
  cache.set(p, { mtimeMs, title });
  return title;
}

/**
 * Rename a session on disk exactly like `/rename`: append the event (adding a newline first if the
 * file lacks one) and write the sidecar. Throws on an empty title or a missing transcript.
 */
export function applyRename(transcriptPath: string, sessionId: string, title: string, nowIso: string): void {
  const clean = title.trim();
  if (!clean) throw new Error('empty title');
  if (!existsSync(transcriptPath)) throw new Error(`transcript not found: ${transcriptPath}`);
  let needsNewline = false;
  try {
    const size = statSync(transcriptPath).size;
    if (size > 0) {
      const buf = Buffer.alloc(1);
      const fd = openSync(transcriptPath, 'r');
      try {
        readSync(fd, buf, 0, 1, size - 1);
      } finally {
        closeSync(fd);
      }
      needsNewline = buf[0] !== 0x0a;
    }
  } catch {
    needsNewline = false;
  }
  appendFileSync(transcriptPath, (needsNewline ? '\n' : '') + renameEventLine(clean, sessionId), 'utf8');
  const p = sidecarPath(transcriptPath, sessionId);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, sidecarJson(clean, nowIso), { encoding: 'utf8', mode: 0o600 });
  cache.delete(p);
}
