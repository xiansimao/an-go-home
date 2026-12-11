const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initialBoard, move, solve } = require('../.dev/core/core/board.js');
const { createCatalog, FIRST_LEVELS, parseLevel } = require('../.dev/core/core/levels.js');
const { parseLevelPack } = require('../.dev/core/core/level-pack.js');
const { parsePartnerships } = require('../.dev/core/core/partnerships.js');
const { ProgressStore, SAVE_KEY } = require('../.dev/core/core/progress.js');
const { MemoryStorage } = require('../.dev/core/core/storage.js');
const { verifyPublished } = require('../scripts/dev/verify-campaign.cjs');

const levels = [...FIRST_LEVELS, ...parseLevelPack(require('../assets/levels-extra/ordinary.json'))];
const partnershipBoard = parseLevel('window-17', 12,
  ['a> . * . . . . .', '. . . . . . . .', '. . . b^ . . . a', '. . . . . b . .'],
  { skills: ['jump'], jumpRequiresObstacle: true }, [
    { type: 'fork', id: 'crossing', x: 3, y: 0, uses: 2, intent: 'Shared fork',
      exits: { '>': { to: { x: 4, y: 0 }, facing: '>' }, '^': { to: { x: 4, y: 1 }, facing: '>' } } },
    { type: 'spring', id: 'coil', x: 6, y: 0, uses: 1, direction: 'v', distance: 2, intent: 'Rabbit to its home' },
    { type: 'turn', id: 'sign', x: 5, y: 1, uses: 1, degrees: 90, intent: 'Bear faces home' },
  ], {
    practice: true,
    obstacleDesign: [{ x: 2, y: 0, id: 'box', piece: 'p0', intent: 'Rabbit jumps' }],
    partnerships: [
      { id: 'cage', x: 1, y: 0, type: 'cage', piece: 'p0', opens: 'p1', intent: 'Rabbit releases the bear' },
      { id: 'plate', x: 3, y: 1, type: 'plate', piece: 'p1', floor: 'crossing', intent: 'Bear holds the fork open' },
    ],
  });

function action(level, board, input) {
  const result = move(level, board, input);
  assert.equal(result.status, 'moved', level.id + ' ' + input);
  return result;
}

test('the first twenty-nine levels satisfy score, tutorial, replay, ablation and route criteria', () => {
  const result = verifyPublished(29);
  assert.equal(result.length, 29);
  assert.deepEqual(result.slice(0, 5).map(item => item.shortest), [1, 2, 3, 4, 6]);
  assert.deepEqual([result[5].shortest, result[5].depth, result[5].animals], [16, 2, 3]);
  assert.deepEqual(result.filter(item => item.shortest === 1).map(item => item.block), [1, 3, 5, 7]);
  assert.ok(result[10].shared.some(item => item.deadOrders > 0 && item.depletedDead));
  assert.ok(result[28].marshProof.every(item => item.withoutStop === null));
});

test('save replay restores the cage and partially consumed fork without replaying an obsolete layout', () => {
  const level = partnershipBoard;
  const storage = new MemoryStorage();
  const fixture = levels.slice();
  fixture[16] = level;
  const catalog = createCatalog(fixture);
  function seed(version, actions) {
    storage.set(SAVE_KEY, JSON.stringify({
      schemaVersion: 1, installId: 'install-forest', completed: {}, started: {},
      active: { index: 16, id: 'attempt-forest', levelId: level.id, version, actions },
    }));
  }
  seed(1, ['p0']);
  let progress = new ProgressStore(storage, catalog);
  assert.equal(progress.attempt.board.steps, 0);
  assert.equal(progress.tap('p1').status, 'caged');
  assert.equal(progress.tap('p0').opened, 'p1');
  assert.equal(progress.tap('p1').plate, 'pressed');
  assert.equal(progress.tap('p0!').board.remaining.crossing, 1);
  assert.ok(progress.save());
  const restored = new ProgressStore(storage, catalog);
  assert.deepEqual(restored.attempt.board, progress.attempt.board);
  restored.restart();
  assert.equal(restored.attempt.board.remaining.crossing, 2);
  assert.equal(restored.tap('p1').status, 'caged');
});

test('using the limited fork too soon removes the path and the plate cannot be held by the wrong animal', () => {
  const level = partnershipBoard;
  const start = initialBoard(level);
  const opened = action(level, start, 'p0').board;
  assert.equal(move(level, opened, 'p0!').status, 'blocked');
  const waiting = action(level, opened, 'p1').board;
  const wrong = action(level, waiting, 'p1');
  assert.equal(wrong.plate, 'released');
  assert.equal(wrong.board.remaining.crossing, 1);
  assert.equal(solve(level, wrong.board).status, 'dead');
  const right = action(level, waiting, 'p0!').board;
  assert.equal(action(level, right, 'p1').spent.id, 'crossing');

  const shortage = { ...level, floors: level.floors.map(floor =>
    floor.id === 'crossing' ? { ...floor, uses: 1 } : floor) };
  const spentEarly = ['p0', 'p1', 'p0!'].reduce((board, input) => action(shortage, board, input).board,
    initialBoard(shortage));
  assert.equal(spentEarly.remaining.crossing, 0);
  assert.equal(solve(shortage, spentEarly).status, 'dead');
});

test('unreachable physical switches are searched and explicit cage dependency cycles are rejected', () => {
  const level = partnershipBoard;
  const cage = level.partnerships[0];
  const cycle = [cage, { ...cage, id: 'return-cage', x: 0, y: 1, piece: 'p1', opens: 'p0' }];
  assert.throws(() => parsePartnerships(cycle, level.id, level.width, level.height, level.pieces,
    level.targets, level.floors, []), /Invalid animal partnership/);
  const unreachable = { ...level, partnerships: [{ ...cage, y: 1, x: 0 }, level.partnerships[1]] };
  assert.equal(solve(unreachable).status, 'dead');
});

test('forks accept four incoming directions, treat an unlisted direction as a normal cell, and preserve a blocked use', () => {
  const source = ['a> . . . a', '. . b> . b', '. . . . .'];
  const to = (x, y, facing) => ({ to: { x, y }, facing });
  const common = { type: 'fork', id: 'fork', x: 2, y: 0, uses: 1, intent: 'A route decision' };
  const four = parseLevel('fork-four', 1, source, {}, [{
    ...common, exits: { '>': to(2, 1, 'v'), '^': to(3, 0, '>'), '<': to(1, 2, '^'), v: to(3, 2, '^') },
  }]);
  const waiting = action(four, initialBoard(four), 'p0');
  assert.equal(waiting.effect.redirected, false);
  assert.equal(waiting.to.direction, '>');
  assert.equal(waiting.board.remaining.fork, 1);
  const ordinary = parseLevel('fork-unlisted', 1, source, {}, [{
    ...common, exits: { '^': to(3, 0, '>'), '<': to(1, 2, '^') },
  }]);
  const passing = action(ordinary, initialBoard(ordinary), 'p0');
  assert.equal(passing.to.locked, true);
  assert.equal(passing.board.remaining.fork, 1);
});
