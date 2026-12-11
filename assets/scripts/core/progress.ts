import { initialBoard, move } from './board';
import type { Board, Level, Move } from './board';
import type { LevelCatalog } from './levels';
import { createId } from './random';
import { isRecord, readStored, writeStored } from './storage';
import type { StoragePort } from './storage';

export const SAVE_KEY = 'window-order.progress';
const SCHEMA_VERSION = 1;
const MAX_HISTORY = 512;

export interface Attempt {
  readonly id: string;
  readonly index: number;
  readonly level: Level;
  readonly board: Board;
  readonly actions: readonly string[];
  readonly practice: boolean;
}

export interface Progress {
  readonly installId: string;
  readonly completed: Readonly<Record<string, number>>;
  readonly started: Readonly<Record<string, number>>;
  readonly exhausted: boolean;
  readonly exhaustedLevelCount: number;
  readonly active: { readonly index: number; readonly id: string; readonly levelId: string;
    readonly version: number; readonly actions: readonly string[]; readonly practice?: boolean };
}

function positiveIntegers(value: unknown): Record<string, number> {
  const result: Record<string, number> = Object.create(null);
  if (!isRecord(value)) return result;
  for (const key of Object.keys(value)) {
    const number = value[key];
    if (/^window-\d{2}(?:@[1-9]\d*)?$/.test(key) && typeof number === 'number' &&
        Number.isSafeInteger(number) && number > 0) result[key] = number;
  }
  return result;
}

function scoreKey(level: Level): string {
  return level.version === 1 ? level.id : level.id + '@' + level.version;
}

function restoreBoard(level: Level, value: unknown): { board: Board; actions: string[] } | undefined {
  if (!Array.isArray(value) || value.length > MAX_HISTORY) return undefined;
  let board = initialBoard(level);
  const actions: string[] = [];
  for (const action of value) {
    if (typeof action !== 'string') return undefined;
    const result = move(level, board, action);
    if (result.status !== 'moved') return undefined;
    board = result.board;
    actions.push(action);
  }
  return { board, actions };
}

export class ProgressStore {
  private current: Attempt;
  private readonly completed: Record<string, number>;
  private readonly started: Record<string, number>;
  private exhausted: boolean;
  public readonly installId: string;

  public constructor(private readonly storage: StoragePort, private readonly catalog: LevelCatalog,
                     private readonly newId: (prefix: string) => string = createId, restoreSaved = true) {
    const stored = readStored(storage, SAVE_KEY);
    const root = isRecord(stored) ? stored : {};
    this.installId = typeof root.installId === 'string' && /^install-[a-z0-9-]{1,64}$/.test(root.installId)
      ? root.installId : newId('install');
    this.completed = positiveIntegers(restoreSaved ? root.completed : undefined);
    this.started = positiveIntegers(restoreSaved ? root.started : undefined);
    this.exhausted = restoreSaved && root.exhausted === true && root.exhaustedLevelCount === catalog.size;
    this.current = this.makeAttempt(0);
    if (restoreSaved) this.restore(root);
  }

  public static newGame(storage: StoragePort, catalog: LevelCatalog): ProgressStore {
    return new ProgressStore(storage, catalog, createId, false);
  }

  public static savedIndex(storage: StoragePort, total: number): number | undefined {
    const stored = readStored(storage, SAVE_KEY);
    if (!isRecord(stored) || stored.schemaVersion !== SCHEMA_VERSION || !isRecord(stored.active)) return undefined;
    const { index, levelId, version, id, actions, practice } = stored.active;
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= total ||
        levelId !== 'window-' + (index < 9 ? '0' : '') + (index + 1) ||
        typeof version !== 'number' || !Number.isInteger(version) || version < 1 ||
        typeof id !== 'string' || !/^attempt-[a-z0-9-]{1,64}$/.test(id) ||
        (practice !== undefined && typeof practice !== 'boolean') ||
        !Array.isArray(actions) || actions.length > MAX_HISTORY ||
        !actions.every((action: unknown) => typeof action === 'string' && /^p\d+!?$/.test(action))) return undefined;
    return index;
  }

  private restore(root: Record<string, unknown>): void {
    if (!isRecord(root.active)) return;
    const index = root.active.index;
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 ||
        index >= this.catalog.size || !this.catalog.get(index)) return;
    this.current = this.makeAttempt(index);
    const { active } = root;
    const { level } = this.current;
    if (root.schemaVersion !== SCHEMA_VERSION || active.levelId !== level.id ||
        active.version !== level.version || typeof active.id !== 'string' ||
        !/^attempt-[a-z0-9-]{1,64}$/.test(active.id)) return;
    const attempt = active.practice === false ? this.makeAttempt(index, false) : this.current;
    const restored = restoreBoard(attempt.level, active.actions);
    if (restored) this.current = { ...attempt, id: active.id, ...restored };
  }

  private makeAttempt(index: number, allowPractice = true): Attempt {
    const main = this.catalog.get(index);
    if (!main) throw new Error('Level unavailable at index ' + index);
    const level = (allowPractice && main.practice) || main;
    return { id: this.newId('attempt'), index, level, practice: level !== main, board: initialBoard(level), actions: [] };
  }

  public get attempt(): Attempt { return this.current; }
  public get best(): number | undefined { return this.current.practice ? undefined : this.completed[scoreKey(this.current.level)]; }
  public get completeCount(): number {
    let count = 0;
    for (let i = 0; i < this.catalog.size; i++) {
      const level = this.catalog.get(i);
      if (level && this.completed[scoreKey(level)]) count++;
    }
    return count;
  }

  public noteStart(time: number): boolean {
    if (this.current.practice) return false;
    const id = scoreKey(this.current.level);
    if (this.started[id]) return false;
    this.started[id] = time;
    return true;
  }

  public tap(id: string): Move {
    const result = move(this.current.level, this.current.board, id);
    if (result.status !== 'moved') return result;
    const { level, actions } = this.current;
    this.current = { ...this.current, board: result.board, actions: [...actions, id] };
    if (result.board.won && !this.current.practice) {
      this.completed[scoreKey(level)] = Math.min(this.best ?? Infinity, result.board.steps);
    }
    return result;
  }

  public restart(): void {
    this.current = this.makeAttempt(this.current.index, this.current.practice);
  }

  public enterMainBoard(): boolean {
    if (!this.current.practice || !this.current.board.won) return false;
    this.current = this.makeAttempt(this.current.index, false);
    return true;
  }

  public advance(): boolean {
    if (!this.current.board.won || this.current.practice || !this.catalog.get(this.current.index + 1)) return false;
    this.current = this.makeAttempt(this.current.index + 1);
    return true;
  }

  public markExhausted(): boolean {
    if (this.exhausted || this.completeCount < this.catalog.size) return false;
    this.exhausted = true;
    return true;
  }

  public replayFromStart(): void {
    this.current = this.makeAttempt(0);
  }

  public snapshot(): Progress {
    const { index, id, level, actions, practice } = this.current;
    const staged = this.catalog.get(index)?.practice ? { practice } : {};
    return { installId: this.installId, completed: { ...this.completed }, started: { ...this.started },
      exhausted: this.exhausted, exhaustedLevelCount: this.catalog.size,
      active: { index, id, levelId: level.id, version: level.version, actions, ...staged } };
  }

  public save(): boolean {
    return writeStored(this.storage, SAVE_KEY, { schemaVersion: SCHEMA_VERSION, ...this.snapshot() });
  }
}
