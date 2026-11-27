import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sidecarPath, parseSidecar, renameEventLine, sidecarJson, readSidecarTitle, applyRename } from '../src/core/titleSidecar';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'laia-title-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const ID = '3e0d6311-637d-498a-9cab-3541e5fa8044';

describe('pure helpers (same layout and format as Claude Code /rename)', () => {
  it('sidecar lives at <project dir>/<sessionId>/custom-title.json', () => {
    expect(sidecarPath('/p/-x/abc.jsonl', ID)).toBe(`/p/-x/${ID}/custom-title.json`);
  });

  it('parseSidecar accepts the old and the new format and rejects junk', () => {
    expect(parseSidecar('{"customTitle":"LaiaSocial"}')).toBe('LaiaSocial');
    expect(parseSidecar('{"customTitle":"  Con espacios ","by":"user","at":"2026-10-28T00:00:00Z"}')).toBe('Con espacios');
    expect(parseSidecar('{"customTitle":"   "}')).toBeNull();
    expect(parseSidecar('nope')).toBeNull();
    expect(parseSidecar('{"title":"x"}')).toBeNull();
  });

  it('renameEventLine is the pair of transcript events Claude Code appends (custom-title + agent-name)', () => {
    const lines = renameEventLine('Nuevo nombre', ID).split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe('');
    expect(JSON.parse(lines[0]!)).toEqual({ type: 'custom-title', customTitle: 'Nuevo nombre', sessionId: ID });
    expect(JSON.parse(lines[1]!)).toEqual({ type: 'agent-name', agentName: 'Nuevo nombre', sessionId: ID });
  });

  it('sidecarJson records who renamed and when', () => {
    expect(JSON.parse(sidecarJson('Nuevo', '2026-10-28T10:00:00.000Z'))).toEqual({ customTitle: 'Nuevo', by: 'host', at: '2026-10-28T10:00:00.000Z' });
  });
});

describe('filesystem', () => {
  it('readSidecarTitle returns null when missing and the title when present', () => {
    const transcript = join(dir, `${ID}.jsonl`);
    writeFileSync(transcript, '');
    expect(readSidecarTitle(transcript, ID)).toBeNull();
    mkdirSync(join(dir, ID));
    writeFileSync(join(dir, ID, 'custom-title.json'), '{"customTitle":"Desde sidecar"}');
    expect(readSidecarTitle(transcript, ID)).toBe('Desde sidecar');
  });

  it('applyRename appends both events and writes the sidecar, leaving history intact', () => {
    const transcript = join(dir, `${ID}.jsonl`);
    const before = '{"type":"user","sessionId":"' + ID + '","message":{"role":"user","content":"hola"}}\n';
    writeFileSync(transcript, before);
    applyRename(transcript, ID, 'Mi título', '2026-10-28T10:00:00.000Z');
    const after = readFileSync(transcript, 'utf8');
    expect(after.startsWith(before)).toBe(true);
    const lines = after.trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[1]!)).toEqual({ type: 'custom-title', customTitle: 'Mi título', sessionId: ID });
    expect(JSON.parse(lines[2]!)).toEqual({ type: 'agent-name', agentName: 'Mi título', sessionId: ID });
    expect(readSidecarTitle(transcript, ID)).toBe('Mi título');
  });

  it('applyRename tolerates a transcript that does not end with a newline', () => {
    const transcript = join(dir, `${ID}.jsonl`);
    writeFileSync(transcript, '{"type":"user","sessionId":"x"}');
    applyRename(transcript, ID, 'T', '2026-10-28T10:00:00.000Z');
    const lines = readFileSync(transcript, 'utf8').trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[0]!).type).toBe('user');
  });

  it('applyRename refuses an empty title', () => {
    const transcript = join(dir, `${ID}.jsonl`);
    writeFileSync(transcript, '');
    expect(() => applyRename(transcript, ID, '   ', '2026-10-28T10:00:00.000Z')).toThrow();
  });
});
