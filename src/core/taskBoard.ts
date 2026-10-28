/**
 * File access for the task board (`~/.laia/tasks.json`).
 *
 * Read is cached by mtime (cheap on every tree refresh). Write re-reads the file first, applies the
 * mutator, and writes atomically (tmp + rename) so the tutor CLI and the extension can both write
 * without clobbering each other.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { emptyBoard, parseBoard, serializeBoard, type Board } from './tasks';

export function defaultLaiaHome(): string {
  return process.env.LAIA_HOME || join(homedir(), '.laia');
}

export function defaultBoardPath(): string {
  return join(defaultLaiaHome(), 'tasks.json');
}

export class TaskBoard {
  private cache: { mtimeMs: number; board: Board } | null = null;

  constructor(readonly path: string) {}

  read(): Board {
    let mtimeMs: number;
    try {
      mtimeMs = statSync(this.path).mtimeMs;
    } catch {
      this.cache = null;
      return emptyBoard();
    }
    if (this.cache && this.cache.mtimeMs === mtimeMs) return this.cache.board;
    let board: Board;
    try {
      board = parseBoard(readFileSync(this.path, 'utf8'));
    } catch {
      board = emptyBoard();
    }
    this.cache = { mtimeMs, board };
    return board;
  }

  write(mutate: (board: Board) => Board): Board {
    this.cache = null;
    const next = mutate(this.read());
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.${process.pid}.tmp`;
    writeFileSync(tmp, serializeBoard(next), 'utf8');
    renameSync(tmp, this.path);
    this.cache = null;
    return next;
  }

  exists(): boolean {
    return existsSync(this.path);
  }
}
