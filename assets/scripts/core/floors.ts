import type { Direction, Point } from './board';
import { isRecord } from './storage';

export const DIRECTIONS: readonly Direction[] = ['>', '<', '^', 'v', '↗', '↘', '↙', '↖'];
export const ROTATION_ANGLES = [45, 90, 135, 180, 225, 270, 315] as const;

export type Floor = Point & { readonly intent?: string; readonly id?: string; readonly uses?: number } & (
  | { readonly type: 'portal'; readonly to: Point; readonly variant?: 'near' }
  | { readonly type: 'spring'; readonly direction: Direction; readonly distance: number }
  | { readonly type: 'mud'; readonly ignoredBy?: string }
  | { readonly type: 'turn'; readonly degrees: typeof ROTATION_ANGLES[number] }
  | { readonly type: 'fork'; readonly exits: Readonly<Partial<Record<Direction, ForkExit>>> }
);

export interface ForkExit { readonly to: Point; readonly facing: Direction }

export function parseFloors(source: unknown, id: string, width: number, height: number,
                            walls: readonly Point[], occupied: readonly Point[], guidedFork = false): Floor[] {
  const invalid = (): never => { throw new Error('Invalid special floor in ' + id); };
  const point = (value: unknown): Point => {
    if (isRecord(value) && typeof value.x === 'number' && typeof value.y === 'number' &&
        Number.isInteger(value.x) && Number.isInteger(value.y) &&
        value.x >= 0 && value.y >= 0 && value.x < width && value.y < height &&
        !walls.some(wall => wall.x === value.x && wall.y === value.y)) {
      return { x: value.x, y: value.y };
    }
    return invalid();
  };
  const amount = (value: unknown): number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 2 && value <= 3 ? value : invalid();
  if (source === undefined) return [];
  if (!Array.isArray(source)) return invalid();
  const claimed = [...occupied];
  const ids = new Set<string>();
  return source.map((entry: unknown): Floor => {
    if (!isRecord(entry)) return invalid();
    const cell = point(entry);
    const intent = typeof entry.intent === 'string' ? entry.intent.trim() : undefined;
    const design: { intent?: string; id?: string; uses?: number } = intent ? { intent } : {};
    if (entry.uses !== undefined || entry.id !== undefined) {
      if (typeof entry.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(entry.id) || ids.has(entry.id) || !intent ||
          typeof entry.uses !== 'number' || !Number.isInteger(entry.uses) || entry.uses < 1 || entry.uses > 4) {
        return invalid();
      }
      ids.add(entry.id);
      design.id = entry.id;
      design.uses = entry.uses;
    }
    if (claimed.some(other => other.x === cell.x && other.y === cell.y)) return invalid();
    claimed.push(cell);
    if (entry.type === 'portal') {
      const to = point(entry.to);
      if ((to.x === cell.x && to.y === cell.y) ||
          (entry.variant !== undefined && entry.variant !== 'near')) return invalid();
      if (entry.variant === 'near') {
        if (Math.abs(to.x - cell.x) + Math.abs(to.y - cell.y) > 3) return invalid();
        return { ...cell, type: 'portal', to, variant: 'near', ...design };
      }
      return { ...cell, type: 'portal', to, ...design };
    }
    if (entry.type === 'spring') {
      const direction = DIRECTIONS.find(value => value === entry.direction);
      if (!direction) return invalid();
      return { ...cell, type: 'spring', direction, distance: amount(entry.distance), ...design };
    }
    if (entry.type === 'mud' && entry.extraSteps === undefined) return { ...cell, type: 'mud', ...design };
    if (entry.type === 'turn') {
      const degrees = ROTATION_ANGLES.find(angle => angle === entry.degrees);
      if (degrees === undefined) return invalid();
      return { ...cell, type: 'turn', degrees, ...design };
    }
    if (entry.type === 'fork' && isRecord(entry.exits) && design.id) {
      const exits: Partial<Record<Direction, ForkExit>> = {};
      const keys = Object.keys(entry.exits);
      if (keys.length < (guidedFork ? 1 : 2) || keys.length > 4) return invalid();
      for (const key of keys) {
        const exit = entry.exits[key];
        const direction = DIRECTIONS.find(value => value === key);
        if (!direction || !isRecord(exit)) return invalid();
        const facing = DIRECTIONS.find(value => value === exit.facing);
        const to = point(exit.to);
        if (!facing || (to.x === cell.x && to.y === cell.y)) return invalid();
        exits[direction] = { to, facing };
      }
      return { ...cell, type: 'fork', exits, ...design };
    }
    return invalid();
  });
}
