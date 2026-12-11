import type { DesignedObstacle, Partnership } from './partnerships';
import type { CampaignRule } from './campaign';
import { roadGroups } from './roads';
import type { RoadNetwork } from './roads';

export type Direction = '>' | '<' | '^' | 'v' | '↗' | '↘' | '↙' | '↖';
export type Kind = 'a' | 'b' | 'c' | 'd';
export type Skill = 'jump' | 'break';
export type TerrainLink = 'jump-mud' | 'break-spring' | 'turn-skill';
export type Lesson = 'slide' | 'mud' | 'portal' | 'spring' | 'turn' | 'fork' | 'jump' | 'break';
export interface ChapterRule {
  readonly phase: 'lesson' | 'integration' | 'challenge';
  readonly lesson?: Lesson;
  readonly buffer: boolean;
  readonly theme: string;
  readonly score: number;
  readonly depth: number;
}
export const SKILLS: Readonly<Partial<Record<Kind, Skill>>> = { a: 'jump', b: 'break' };
export const SKILL_SUFFIX = '!';
export interface Point { readonly x: number; readonly y: number }
export interface Piece extends Point {
  readonly id: string;
  readonly kind: Kind;
  readonly direction: Direction;
  readonly locked: boolean;
}
export interface Target extends Point { readonly kind: Kind }
export interface Difficulty {
  readonly isTutorial?: boolean;
  readonly guide?: string;
  readonly hint?: string;
  readonly reference?: readonly string[];
  readonly highlight?: string;
  readonly par?: number;
  readonly limit?: number;
  readonly skills?: readonly Skill[];
  readonly jumpRequiresObstacle?: boolean;
  readonly links?: readonly TerrainLink[];
  readonly chapter?: ChapterRule;
  readonly campaign?: CampaignRule;
  readonly actionLimits?: Readonly<Partial<Record<Skill | 'allSkills', number>>>;
  readonly preventedSkill?: { readonly animal: string; readonly at: Point };
  readonly preventedStop?: { readonly animal: string; readonly by: string; readonly at: Point };
}
export interface Level {
  readonly id: string;
  readonly version: number;
  readonly difficulty: Difficulty;
  readonly width: number;
  readonly height: number;
  readonly walls: readonly Point[];
  readonly targets: readonly Target[];
  readonly pieces: readonly Piece[];
  readonly floors: readonly Floor[];
  readonly obstacles: readonly Point[];
  readonly partnerships?: readonly Partnership[];
  readonly obstacleDesign?: readonly DesignedObstacle[];
  readonly practice?: Level;
  readonly roads?: RoadNetwork;
}
export interface Board {
  readonly pieces: readonly Piece[];
  readonly steps: number;
  readonly won: boolean;
  readonly obstacles: readonly Point[];
  readonly remaining: Readonly<Record<string, number>>;
  readonly opened: readonly string[];
  readonly skillActions: Readonly<Record<Skill, number>>;
}
export interface FloorEffect {
  readonly floor: Floor;
  readonly redirected: boolean;
}
export type Move =
  | { readonly status: 'moved'; readonly board: Board; readonly from: Piece; readonly to: Piece; readonly effect?: FloorEffect;
      readonly skill?: Skill; readonly broken?: Point; readonly entered?: Point;
      readonly blockedBy?: Floor; readonly crossed?: Floor; readonly approach: number;
      readonly stoppedBy?: string;
      readonly roadTurn?: boolean;
      readonly spent?: Floor; readonly opened?: string; readonly plate?: 'pressed' | 'released' }
  | { readonly status: 'blocked' | 'caged' | 'locked' | 'missing' | 'finished' | 'budget' };

const vectors: Record<Direction, Point> = {
  '>': { x: 1, y: 0 }, '<': { x: -1, y: 0 },
  '^': { x: 0, y: -1 }, v: { x: 0, y: 1 },
  '↗': { x: 1, y: -1 }, '↘': { x: 1, y: 1 },
  '↙': { x: -1, y: 1 }, '↖': { x: -1, y: -1 },
};
const clockwise: readonly Direction[] = ['^', '↗', '>', '↘', 'v', '↙', '<', '↖'];

function gridDistance(a: Point, x: number, y: number): number {
  return Math.max(Math.abs(x - a.x), Math.abs(y - a.y));
}

function at(point: Point, x: number, y: number): boolean {
  return point.x === x && point.y === y;
}

export function initialBoard(level: Level): Board {
  const remaining: Record<string, number> = {};
  for (const floor of level.floors) {
    if (floor.id && floor.uses !== undefined) remaining[floor.id] = floor.uses;
  }
  return { pieces: level.pieces, obstacles: level.obstacles, steps: 0, won: false, remaining, opened: [],
    skillActions: { jump: 0, break: 0 } };
}

export function isCaged(level: Level, board: Board, id: string): boolean {
  return Boolean(level.partnerships?.some(rule => rule.type === 'cage' && rule.opens === id &&
    board.opened.indexOf(id) < 0));
}

export function isPressed(board: Board, rule: Partnership): boolean {
  return board.pieces.some(piece => piece.id === rule.piece && at(rule, piece.x, piece.y));
}

export function canUseSkill(level: Level, piece: Piece): boolean {
  const skill = SKILLS[piece.kind];
  return !piece.locked && skill !== undefined && level.difficulty.skills?.some(value => value === skill) === true;
}

export function move(level: Level, board: Board, action: string): Move {
  if (board.won) return { status: 'finished' };
  const active = action.endsWith(SKILL_SUFFIX);
  const id = active ? action.slice(0, -1) : action;
  const from = board.pieces.find(piece => piece.id === id);
  if (!from) return { status: 'missing' };
  if (from.locked) return { status: 'locked' };
  if (isCaged(level, board, id)) return { status: 'caged' };

  const delta = vectors[from.direction];
  let { x, y } = from;
  const terrain = level.floors.filter(item =>
    (!item.id || board.remaining[item.id] > 0) && (item.type !== 'mud' || item.ignoredBy !== id));
  const partnerships = level.partnerships ?? [];
  const gates = partnerships.filter(rule => rule.type === 'plate');
  const controls = partnerships.filter(rule => rule.piece === id);
  const inside = (px: number, py: number): boolean =>
    px >= 0 && py >= 0 && px < level.width && py < level.height;
  const closedGate = (px: number, py: number): boolean =>
    gates.some(gate => terrain.some(item => item.id === gate.floor && at(item, px, py)) && !isPressed(board, gate));
  const free = (px: number, py: number): boolean =>
    inside(px, py) &&
    !level.walls.some(wall => at(wall, px, py)) &&
    !board.obstacles.some(obstacle => at(obstacle, px, py)) &&
    !mudAt(px, py) &&
    !closedGate(px, py) &&
    !board.pieces.some(piece => piece !== from && at(piece, px, py));
  const mudAt = (px: number, py: number): Floor | undefined =>
    terrain.find(item => item.type === 'mud' && at(item, px, py));
  const clearCorner = (px: number, py: number, heading: Point): boolean =>
    !heading.x || !heading.y || (free(px + heading.x, py) && free(px, py + heading.y));
  const canEnter = (px: number, py: number, heading: Point): boolean =>
    clearCorner(px, py, heading) && free(px + heading.x, py + heading.y);
  const followsRoad = (px: number, py: number): boolean =>
    !level.roads || level.roads.outgoing(px, py).indexOf(from.direction) >= 0;
  const floorAt = (px: number, py: number): Floor | undefined => terrain.find(item =>
    at(item, px, py) && (item.type !== 'spring' ||
      (item.direction !== from.direction && gridDistance(from, px, py) >= 2)) &&
    (item.type !== 'fork' || item.exits[from.direction] !== undefined));
  let floor: Floor | undefined;
  let broken: Point | undefined;
  let skill: Skill | undefined;
  let entered: Point | undefined;
  let blockedBy: Floor | undefined;
  let crossed: Floor | undefined;
  let stoppedBy: string | undefined;
  if (active) {
    if (!canUseSkill(level, from)) return { status: 'blocked' };
    if (!followsRoad(x, y)) return { status: 'blocked' };
    const prevented = level.difficulty.preventedSkill;
    if (prevented?.animal === id && at(prevented.at, x, y)) return { status: 'blocked' };
    skill = SKILLS[from.kind];
    const near = { x: x + delta.x, y: y + delta.y };
    if (!clearCorner(x, y, delta)) return { status: 'blocked' };
    if (skill === 'break') {
      broken = board.obstacles.find(point => at(point, near.x, near.y));
      if (!broken) return { status: 'blocked' };
    } else {
      const far = { x: x + delta.x * 2, y: y + delta.y * 2 };
      if (!followsRoad(near.x, near.y)) return { status: 'blocked' };
      const ditch = mudAt(near.x, near.y);
      if (closedGate(near.x, near.y) || (level.difficulty.jumpRequiresObstacle && !ditch &&
          !board.obstacles.some(crate => at(crate, near.x, near.y)))) return { status: 'blocked' };
      if (!inside(near.x, near.y) || level.walls.some(wall => at(wall, near.x, near.y)) ||
          board.pieces.some(piece => at(piece, near.x, near.y)) || !canEnter(near.x, near.y, delta)) {
        return { status: 'blocked' };
      }
      ({ x, y } = far);
      entered = far;
      crossed = ditch;
      floor = ditch?.id ? undefined : floorAt(x, y);
    }
  } else {
    while (followsRoad(x, y) && canEnter(x, y, delta)) {
      x += delta.x;
      y += delta.y;
      floor = floorAt(x, y);
      if (floor || controls.some(rule => at(rule, x, y) &&
          (rule.type === 'plate' || board.opened.indexOf(rule.opens) < 0))) break;
    }
    if (at(from, x, y)) return { status: 'blocked' };
    if (!floor && followsRoad(x, y) && clearCorner(x, y, delta)) {
      blockedBy = mudAt(x + delta.x, y + delta.y);
      stoppedBy = board.pieces.find(piece => piece !== from && at(piece, x + delta.x, y + delta.y))?.id;
    }
  }
  const approach = gridDistance(from, x, y);
  let direction = from.direction;
  let shifted = false;
  if (floor?.type === 'turn') {
    direction = clockwise[(clockwise.indexOf(direction) + floor.degrees / 45) % clockwise.length];
    shifted = true;
  } else if (floor?.type === 'portal' && free(floor.to.x, floor.to.y)) {
    ({ x, y } = floor.to);
    shifted = true;
  } else if (floor?.type === 'spring') {
    const launch = vectors[floor.direction];
    for (let count = 0; count < floor.distance && canEnter(x, y, launch); count++) {
      x += launch.x;
      y += launch.y;
    }
    shifted = !at(floor, x, y);
  } else if (floor?.type === 'fork') {
    const exit = floor.exits[from.direction];
    if (exit && free(exit.to.x, exit.to.y)) {
      ({ x, y } = exit.to);
      direction = exit.facing;
      shifted = true;
    }
  }
  let roadTurn = false;
  const exits = level.roads?.outgoing(x, y);
  if (floor?.type !== 'turn' && floor?.type !== 'fork' && exits?.length === 1 && exits[0] !== direction) {
    direction = exits[0];
    roadTurn = true;
  }

  const steps = board.steps + 1;
  const preventedStop = level.difficulty.preventedStop;
  if (preventedStop?.animal === id && preventedStop.by === stoppedBy && at(preventedStop.at, x, y)) {
    return { status: 'blocked' };
  }
  if (level.difficulty.limit !== undefined && steps > level.difficulty.limit) return { status: 'budget' };
  const skillActions = skill ? { ...board.skillActions, [skill]: board.skillActions[skill] + 1 } : board.skillActions;
  const limits = level.difficulty.actionLimits;
  if (skill && ((limits?.[skill] ?? Infinity) < skillActions[skill] ||
      (limits?.allSkills ?? Infinity) < skillActions.jump + skillActions.break)) return { status: 'budget' };
  const to: Piece = {
    ...from, x, y, direction,
    locked: level.targets.some(target => target.kind === from.kind && at(target, x, y)),
  };
  const pieces = board.pieces.map(piece => piece.id === id ? to : piece);
  const obstacles = broken ? board.obstacles.filter(point => point !== broken) : board.obstacles;
  const opened = controls.find(rule => rule.type === 'cage' && at(rule, x, y) && board.opened.indexOf(rule.opens) < 0);
  const plate = controls.find(rule => rule.type === 'plate' && at(rule, x, y) !== at(rule, from.x, from.y));
  const used = blockedBy ?? (crossed?.id ? crossed : undefined) ?? (shifted ? floor : undefined);
  const remaining = used?.id ? { ...board.remaining, [used.id]: board.remaining[used.id] - 1 } : board.remaining;
  const spent = used?.id && remaining[used.id] === 0 ? used : undefined;
  return { status: 'moved', from, to, skill, broken, entered, blockedBy, crossed, approach, stoppedBy, roadTurn,
    effect: floor && { floor, redirected: !at(floor, x, y) },
    spent, opened: opened?.type === 'cage' ? opened.opens : undefined,
    plate: plate && (at(plate, x, y) ? 'pressed' : 'released'),
    board: { pieces, obstacles, steps, remaining, skillActions, opened: opened?.type === 'cage' ?
      [...board.opened, opened.opens].sort() : board.opened, won: pieces.every(piece => piece.locked) } };
}

export type SearchResult =
  | { readonly status: 'solved'; readonly actions: readonly string[] }
  | { readonly status: 'dead' | 'unknown' };

function boardKey(board: Board, limited: boolean): string {
  return board.pieces.map(piece => piece.x + ',' + piece.y + ',' + piece.direction + Number(piece.locked)).join(';') +
    '|' + board.obstacles.map(point => point.x + ',' + point.y).join(';') +
    '|' + Object.keys(board.remaining).map(id => board.remaining[id]).join(',') + '|' + board.opened.join(',') +
    (limited ? '|' + board.skillActions.jump + ',' + board.skillActions.break : '');
}

export function* searchBoard(level: Level, board: Board, budget: number,
                             sliceSize = Infinity): Generator<undefined, SearchResult> {
  const groups = roadGroups(level, board);
  if (groups.length === 1) return yield* searchGroup(level, board, budget, sliceSize);
  const actions: string[] = [];
  for (const group of groups) {
    const result = yield* searchGroup(group.level, group.board, budget, sliceSize);
    if (result.status !== 'solved') return result;
    actions.push(...result.actions);
    if (board.steps + actions.length > (level.difficulty.limit ?? Infinity)) return { status: 'dead' };
  }
  return { status: 'solved', actions };
}

function* searchGroup(level: Level, board: Board, budget: number,
                      sliceSize: number): Generator<undefined, SearchResult> {
  interface SearchNode { state: Board; key: string; parent?: SearchNode; action?: string }
  const buckets: SearchNode[][][] = [];
  const enqueue = (node: SearchNode): void => {
    // An action can lock at most one animal. This bound stays valid with portals and skills.
    const remaining = node.state.pieces.filter(piece => !piece.locked).length;
    const priority = node.state.steps + remaining;
    if (level.difficulty.limit !== undefined && priority > level.difficulty.limit) return;
    ((buckets[priority] ??= [])[remaining] ??= []).push(node);
  };
  const limited = level.difficulty.actionLimits !== undefined;
  const startKey = boardKey(board, limited);
  enqueue({ state: board, key: startKey });
  const best = new Map([[startKey, board.steps]]);
  let visited = 0;
  for (let priority = board.steps; priority < buckets.length; priority++) {
    const bucket = buckets[priority];
    if (!bucket) continue;
    for (;;) {
      const node = bucket.find(group => group?.length)?.pop();
      if (!node) break;
      const { state, key } = node;
      if (best.get(key) !== state.steps) continue;
      if (state.won) {
        const actions: string[] = [];
        for (let cursor: SearchNode | undefined = node; cursor?.action !== undefined; cursor = cursor.parent) {
          actions.push(cursor.action);
        }
        return { status: 'solved', actions: actions.reverse() };
      }
      if (visited >= budget) return { status: 'unknown' };
      if (visited > 0 && visited % sliceSize === 0) yield undefined;
      visited++;
      for (let index = state.pieces.length - 1; index >= 0; index--) {
        const piece = state.pieces[index];
        if (piece.locked || isCaged(level, state, piece.id)) continue;
        const options = canUseSkill(level, piece) ? [piece.id, piece.id + SKILL_SUFFIX] : [piece.id];
        for (const option of options) {
          const candidate = move(level, state, option);
          if (candidate.status !== 'moved') continue;
          const next = boardKey(candidate.board, limited);
          const nextCost = candidate.board.steps;
          if ((best.get(next) ?? Infinity) <= nextCost) continue;
          best.set(next, nextCost);
          enqueue({ state: candidate.board, key: next, parent: node, action: option });
        }
      }
    }
    delete buckets[priority];
  }
  return { status: 'dead' };
}

export function solve(level: Level, board = initialBoard(level), budget = 10000): SearchResult {
  const result = searchBoard(level, board, budget).next();
  return result.done ? result.value : { status: 'unknown' };
}

import type { Floor } from './floors';
