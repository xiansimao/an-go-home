import type { Piece, Point, Target } from './board';
import type { Floor } from './floors';
import { isRecord } from './storage';

export type Partnership = Point & { readonly id: string; readonly piece: string; readonly intent: string } & (
  | { readonly type: 'cage'; readonly opens: string }
  | { readonly type: 'plate'; readonly floor: string }
);

export interface DesignedObstacle extends Point {
  readonly id: string;
  readonly piece: string;
  readonly intent: string;
}

const at = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

export function parsePartnerships(source: unknown, id: string, width: number, height: number,
                                  pieces: readonly Piece[], targets: readonly Target[], floors: readonly Floor[],
                                  blocked: readonly Point[]): Partnership[] {
  if (source === undefined) return [];
  const invalid = (): never => { throw new Error('Invalid animal partnership in ' + id); };
  if (!Array.isArray(source)) return invalid();
  const ids = new Set<string>();
  const claimed = [...pieces, ...targets, ...floors, ...blocked];
  const caged = new Map<string, string>();
  const gates = new Set<string>();
  const rules = source.map((raw: unknown): Partnership => {
    if (!isRecord(raw)) return invalid();
    const { x, y, piece, intent } = raw;
    if (typeof raw.id !== 'string' || !raw.id.trim() || ids.has(raw.id) || typeof intent !== 'string' ||
        !intent.trim() || typeof piece !== 'string' || !pieces.some(item => item.id === piece) ||
        typeof x !== 'number' || !Number.isInteger(x) || x < 0 || x >= width ||
        typeof y !== 'number' || !Number.isInteger(y) || y < 0 || y >= height ||
        claimed.some(cell => at(cell, { x, y }))) return invalid();
    ids.add(raw.id);
    claimed.push({ x, y });
    const point = { id: raw.id, intent: intent.trim(), piece, x, y };
    if (raw.type === 'cage') {
      const opens = raw.opens;
      if (typeof opens !== 'string' || !pieces.some(item => item.id === opens) || caged.has(opens)) return invalid();
      caged.set(opens, piece);
      return { ...point, type: 'cage', opens };
    }
    const floor = raw.floor;
    if (raw.type !== 'plate' || typeof floor !== 'string' || gates.has(floor) ||
        !floors.some(item => item.id === floor && item.type === 'fork')) return invalid();
    gates.add(floor);
    return { ...point, type: 'plate', floor };
  });
  for (const animal of caged.keys()) {
    const chain = new Set<string>();
    let current: string | undefined = animal;
    while (current) {
      if (chain.has(current)) return invalid();
      chain.add(current);
      current = caged.get(current);
    }
  }
  return rules;
}

export function parseObstacleDesign(source: unknown, id: string, obstacles: readonly Point[],
                                    pieces: readonly Piece[]): DesignedObstacle[] {
  if (source === undefined) return [];
  const invalid = (): never => { throw new Error('Invalid obstacle design in ' + id); };
  if (!Array.isArray(source) || source.length !== obstacles.length) return invalid();
  const seen = new Set<string>();
  const cells = new Set<string>();
  return source.map((raw: unknown): DesignedObstacle => {
    if (!isRecord(raw)) return invalid();
    const { x, y, piece, intent } = raw;
    const coordinate = x + ',' + y;
    if (typeof raw.id !== 'string' || !raw.id.trim() || seen.has(raw.id) ||
        typeof x !== 'number' || typeof y !== 'number' || cells.has(coordinate) ||
        !obstacles.some(point => at(point, { x, y })) || typeof piece !== 'string' ||
        !pieces.some(item => item.id === piece) || typeof intent !== 'string' || !intent.trim()) return invalid();
    seen.add(raw.id);
    cells.add(coordinate);
    return { id: raw.id, piece, intent: intent.trim(), x, y };
  });
}
