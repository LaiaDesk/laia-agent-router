/**
 * Lazy parsing with a cache keyed by (path, mtime). A session is only parsed when it is
 * needed (when opening it, or when traversing recaps/search) and is reused until the file
 * changes. Keeps the tree fast without parsing thousands of transcripts at once.
 */

import { statSync } from 'node:fs';
import { parseTranscriptFile } from '../parser';
import type { ParsedSession } from '../types';
import { readSidecarTitle } from './titleSidecar';

const cache = new Map<string, { mtimeMs: number; data: ParsedSession }>();

export function getDetail(path: string): ParsedSession {
  let mtimeMs = 0;
  try {
    mtimeMs = statSync(path).mtimeMs;
  } catch {
    // file missing: parseTranscriptFile will throw and the caller decides
  }
  const hit = cache.get(path);
  if (hit && hit.mtimeMs === mtimeMs) return hit.data;
  const data = parseTranscriptFile(path);
  cache.set(path, { mtimeMs, data });
  return data;
}

export function clearDetailCache(): void {
  cache.clear();
}

/**
 * Readable label for a session, identical to what Claude Code shows in `/resume` (binary 2.1.332):
 * agent name → last `custom-title` event → sidecar `custom-title.json` → AI title → summary →
 * first human message → short id. Pass `path` so the sidecar can be consulted.
 */
export function sessionLabel(detail: ParsedSession, fallbackId: string, path?: string): string {
  const sidecar = path ? readSidecarTitle(path, fallbackId) : null;
  const declared = detail.agentName ?? detail.customTitle ?? sidecar ?? detail.aiTitle ?? detail.summary;
  if (declared) return declared;
  const firstUser = detail.messages.find((m) => m.role === 'user' && !m.meta && m.text);
  if (firstUser) {
    const clean = firstUser.text.replace(/\s+/g, ' ').trim();
    return clean.length > 64 ? clean.slice(0, 64) + '…' : clean;
  }
  return fallbackId.slice(0, 8);
}
