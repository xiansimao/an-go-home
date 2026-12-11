import type { Board, Direction, Level, Point } from './board';

export type Road = readonly Point[];

export interface RoadNetwork {
  readonly paths: readonly Road[];
  outgoing(x: number, y: number): readonly Direction[];
}

const vectors: Readonly<Record<Direction, Point>> = {
  '>': { x: 1, y: 0 }, '<': { x: -1, y: 0 }, v: { x: 0, y: 1 }, '^': { x: 0, y: -1 },
  '↗': { x: 1, y: -1 }, '↘': { x: 1, y: 1 }, '↙': { x: -1, y: 1 }, '↖': { x: -1, y: -1 },
};

export function parseRoads(raw: unknown, width: number, height: number, id: string): RoadNetwork | undefined {
  if (raw === undefined) return undefined;
  const invalid = (): never => { throw new Error('Invalid road layout in ' + id); };
  if (!Array.isArray(raw) || !raw.length) return invalid();
  const edges = new Map<number, Direction[]>();
  const paths = raw.map((path: unknown): Road => {
    if (typeof path !== 'string') return invalid();
    const corners = path.trim().split(/\s+/).map(cell => {
      if (!/^\d+,\d+$/.test(cell)) return invalid();
      const [x, y] = cell.split(',').map(Number);
      if (x >= width || y >= height) return invalid();
      return { x, y };
    });
    if (corners.length < 2) return invalid();
    for (let index = 1; index < corners.length; index++) {
      let { x, y } = corners[index - 1];
      const end = corners[index];
      const dx = Math.sign(end.x - x), dy = Math.sign(end.y - y);
      if ((!dx && !dy) || (dx && dy && Math.abs(end.x - x) !== Math.abs(end.y - y))) return invalid();
      const direction = (Object.keys(vectors) as Direction[]).find(key =>
        vectors[key].x === dx && vectors[key].y === dy);
      if (!direction) return invalid();
      while (x !== end.x || y !== end.y) {
        const cell = y * width + x;
        const labels = edges.get(cell) ?? [];
        if (labels.indexOf(direction) < 0) labels.push(direction);
        edges.set(cell, labels);
        x += dx;
        y += dy;
      }
    }
    return corners;
  });
  return { paths, outgoing: (x, y) => edges.get(y * width + x) ?? [] };
}

export function roadGroups(level: Level, board: Board): { level: Level; board: Board }[] {
  if (!level.roads || level.difficulty.actionLimits) return [{ level, board }];
  const { width, height } = level;
  const index = (point: Point): number => point.y * width + point.x;
  const parents = Array.from({ length: width * height }, (_, i) => i);
  const root = (i: number): number => {
    while (parents[i] !== i) {
      parents[i] = parents[parents[i]];
      i = parents[i];
    }
    return i;
  };
  const join = (a: Point, b: Point): void => { parents[root(index(a))] = root(index(b)); };
  const addStep = (a: Point, d: Point): Point | undefined => {
    const b = { x: a.x + d.x, y: a.y + d.y };
    if (b.x < 0 || b.y < 0 || b.x >= width || b.y >= height) return undefined;
    join(a, b);
    if (d.x && d.y) {
      join(a, { x: b.x, y: a.y });
      join(a, { x: a.x, y: b.y });
    }
    return b;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (const direction of level.roads.outgoing(x, y)) {
        addStep({ x, y }, vectors[direction]);
      }
    }
  }
  for (const floor of level.floors) {
    if (floor.type === 'portal') join(floor, floor.to);
    if (floor.type === 'fork') {
      for (const direction of Object.keys(floor.exits) as Direction[]) {
        const exit = floor.exits[direction];
        if (exit) join(floor, exit.to);
      }
    }
    if (floor.type === 'spring') {
      let cell: Point | undefined = floor;
      for (let run = 0; cell && run < floor.distance; run++) {
        cell = addStep(cell, vectors[floor.direction]);
      }
    }
  }
  const partnerships = level.partnerships ?? [];
  for (const rule of partnerships) {
    const source = board.pieces.find(piece => piece.id === rule.piece);
    const dependent = rule.type === 'cage' ? board.pieces.find(piece => piece.id === rule.opens) :
      level.floors.find(floor => floor.id === rule.floor);
    if (source) join(source, rule);
    if (dependent) join(rule, dependent);
  }
  const groups = new Set(board.pieces.map(piece => root(index(piece))));
  if (groups.size <= 1) return [{ level, board }];
  return Array.from(groups).map(group => {
    const belongs = (point: Point): boolean => root(index(point)) === group;
    const pieces = board.pieces.filter(belongs);
    return {
      level: { ...level, pieces: level.pieces.filter(belongs), targets: level.targets.filter(belongs),
        floors: level.floors.filter(belongs), partnerships: partnerships.filter(belongs) },
      board: { ...board, pieces, won: pieces.every(piece => piece.locked), steps: 0 },
    };
  });
}
