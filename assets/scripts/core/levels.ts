import type { Difficulty, Direction, Kind, Level, Piece, Point, Target } from './board';
import { DIRECTIONS, parseFloors } from './floors';
import { SKILLS, SKILL_SUFFIX } from './board';
import { parseObstacleDesign, parsePartnerships } from './partnerships';
import { OPENING_LEVELS } from './opening-sample';
import { CAMPAIGN_MAX_EDGE, CAMPAIGN_MAX_STEPS } from './campaign';
import { parseRoads } from './roads';

const kinds: readonly string[] = ['a', 'b', 'c', 'd'];

export function parseLevel(id: string, version: number, source: readonly string[],
                           difficulty: Difficulty = {}, floorSource?: unknown,
                           structure?: { readonly partnerships?: unknown; readonly obstacleDesign?: unknown;
                             readonly practice?: boolean; readonly roads?: unknown }): Level {
  const rows = source.map(row => row.trim().split(/\s+/));
  const width = rows[0]?.length ?? 0;
  const walls: Point[] = [];
  const targets: Target[] = [];
  const pieces: Piece[] = [];
  const obstacles: Point[] = [];
  const maxWidth = difficulty.campaign ? CAMPAIGN_MAX_EDGE : 9;
  const maxHeight = difficulty.campaign ? CAMPAIGN_MAX_EDGE : 10;
  const maxSteps = difficulty.campaign ? CAMPAIGN_MAX_STEPS : 50;
  if (!id || !Number.isInteger(version) || version < 1 || !width ||
      rows.length > maxHeight || width > maxWidth || rows.some(row => row.length !== width)) {
    throw new Error('Invalid level dimensions or identity: ' + id);
  }

  rows.forEach((row, y) => row.forEach((token, x) => {
    if (token === '.') return;
    if (token === '#') {
      walls.push({ x, y });
    } else if (token === '*') {
      obstacles.push({ x, y });
    } else if (kinds.indexOf(token) >= 0) {
      targets.push({ kind: token as Kind, x, y });
    } else if (token.length === 2 && kinds.indexOf(token[0]) >= 0 && DIRECTIONS.some(dir => dir === token[1])) {
      pieces.push({ id: 'p' + pieces.length, kind: token[0] as Kind,
        direction: token[1] as Direction, x, y, locked: false });
    } else {
      throw new Error('Unknown cell ' + token + ' in ' + id);
    }
  }));
  if (!pieces.length || kinds.some(kind => pieces.filter(piece => piece.kind === kind).length !==
      targets.filter(target => target.kind === kind).length)) {
    throw new Error('Pieces and targets must match in ' + id);
  }
  if ((difficulty.par !== undefined && (!Number.isInteger(difficulty.par) || difficulty.par < 1)) ||
      (difficulty.limit !== undefined && (!Number.isInteger(difficulty.limit) || difficulty.limit < 1 ||
        difficulty.limit > maxSteps || (difficulty.par ?? 0) > difficulty.limit)) ||
      (difficulty.highlight !== undefined && !pieces.some(piece => piece.id === difficulty.highlight)) ||
      (difficulty.reference !== undefined &&
        (!difficulty.reference.length || !difficulty.reference.every(step => pieces.some(piece => piece.id === step ||
          (piece.id + SKILL_SUFFIX === step && SKILLS[piece.kind] !== undefined &&
            difficulty.skills?.some(skill => skill === SKILLS[piece.kind])))))) ||
      (difficulty.isTutorial && !difficulty.guide?.trim())) {
    throw new Error('Invalid difficulty configuration in ' + id);
  }
  const chapter = difficulty.chapter;
  const floors = parseFloors(floorSource, id, width, rows.length, [...walls, ...obstacles], [...pieces, ...targets],
    chapter?.phase === 'lesson' && chapter.lesson === 'fork');
  const partnerships = parsePartnerships(structure?.partnerships, id, width, rows.length, pieces, targets, floors,
    [...walls, ...obstacles]);
  const obstacleDesign = parseObstacleDesign(structure?.obstacleDesign, id, obstacles, pieces);
  const roads = parseRoads(structure?.roads, width, rows.length, id);
  if (roads && pieces.some(piece => roads.outgoing(piece.x, piece.y).indexOf(piece.direction) < 0)) {
    throw new Error('Animal starts facing away from its road in ' + id);
  }
  if (structure?.partnerships !== undefined &&
      (walls.length || (!chapter && !difficulty.campaign && !structure.practice && pieces.length < 7) ||
        floors.some(floor => !floor.id) ||
        obstacleDesign.length !== obstacles.length)) {
    throw new Error('Incomplete animal-route design in ' + id);
  }
  return { id, version, width, height: rows.length, walls, pieces, targets, difficulty, floors, obstacles,
    partnerships, obstacleDesign, roads };
}

interface OpeningRecord {
  readonly id: string;
  readonly version: number;
  readonly rows: readonly string[];
  readonly difficulty: Difficulty;
  readonly floors?: unknown;
  readonly roads?: unknown;
  readonly partnerships?: unknown;
  readonly obstacleDesign?: unknown;
  readonly practice?: { readonly rows: readonly string[]; readonly difficulty: Difficulty; readonly floors?: unknown };
}

export const FIRST_LEVELS: readonly Level[] = (OPENING_LEVELS as readonly OpeningRecord[]).map(raw => {
  const { roads, partnerships, obstacleDesign, practice } = raw;
  const level = parseLevel(raw.id, raw.version, raw.rows, raw.difficulty, raw.floors, { roads, partnerships, obstacleDesign });
  return practice ? { ...level, practice: parseLevel(raw.id, raw.version, practice.rows,
    practice.difficulty, practice.floors, { practice: true }) } : level;
});

export interface LevelCatalog {
  readonly size: number;
  get(index: number): Level | undefined;
}

export function createCatalog(first: readonly Level[], total = first.length): LevelCatalog & {
  append(levels: readonly Level[]): void;
} {
  const available = [...first];
  function check(levels: readonly Level[]): void {
    if (levels.length > total || new Set(levels.map(level => level.id)).size !== levels.length) {
      throw new Error('Invalid catalog size or duplicate level ID');
    }
  }
  check(available);
  return {
    size: total,
    get: index => available[index],
    append(levels): void {
      if (available.length !== first.length || available.length + levels.length !== total) {
        throw new Error('Incorrect expansion size or already loaded');
      }
      check([...available, ...levels]);
      available.push(...levels);
    },
  };
}
