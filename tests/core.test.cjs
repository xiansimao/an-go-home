const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initialBoard, move, searchBoard, solve } = require('../.dev/core/core/board.js');
const { FIRST_LEVELS, parseLevel, createCatalog } = require('../.dev/core/core/levels.js');
const { ProgressStore, SAVE_KEY } = require('../.dev/core/core/progress.js');
const { seededRandom } = require('../.dev/core/core/random.js');
const { MemoryStorage } = require('../.dev/core/core/storage.js');

test('the opening introduces bends after the one-tap board', () => {
  const first = FIRST_LEVELS[0];
  assert.deepEqual([first.width, first.height, first.pieces.length, first.difficulty.limit], [4, 2, 1, 5]);
  assert.equal(first.floors.length + first.partnerships.length, 0);
  assert.deepEqual(solve(first).actions, ['p0']);
  const second = FIRST_LEVELS[1];
  assert.equal(solve(second).actions.length, 2);
  assert.equal(solve(FIRST_LEVELS[2]).actions.length, 3);
  for (const level of FIRST_LEVELS.slice(1)) assert.equal(level.floors.length, 0);
});

test('crossing a matching target never locks a piece', () => {
  const level = parseLevel('test', 1, ['a> a .']);
  const result = move(level, initialBoard(level), 'p0');
  assert.equal(result.to.x, 2);
  assert.equal(result.to.locked, false);
  assert.equal(result.board.won, false);
  assert.throws(() => parseLevel('test', 1, ['a> b']));
});

test('progress, next level, replay actions, and corrupted snapshot recovery', () => {
  const storage = new MemoryStorage();
  const catalog = createCatalog(FIRST_LEVELS);
  const game = new ProgressStore(storage, catalog);
  assert.equal(game.advance(), false);
  for (let i = 0; i < FIRST_LEVELS.length; i++) {
    if (game.attempt.practice) {
      for (const action of game.attempt.level.difficulty.reference) game.tap(action);
      assert.equal(game.best, undefined);
      assert.ok(game.enterMainBoard());
    }
    for (const action of game.attempt.level.difficulty.reference) game.tap(action);
    assert.equal(game.attempt.board.won, true);
    assert.equal(game.best, FIRST_LEVELS[i].difficulty.par);
    assert.equal(game.advance(), i < FIRST_LEVELS.length - 1);
  }
  assert.equal(game.save(), true);
  const restored = new ProgressStore(storage, catalog);
  assert.equal(restored.installId, game.installId);
  assert.equal(restored.attempt.id, game.attempt.id);
  assert.deepEqual(restored.attempt.board, game.attempt.board);
  assert.equal(restored.attempt.board.won, true);
  assert.equal(restored.tap('p0').status, 'finished');
  assert.equal(restored.markExhausted(), true);
  assert.equal(restored.markExhausted(), false);
  const snapshot = { schemaVersion: 1, ...restored.snapshot() };
  snapshot.active.actions = ['missing'];
  storage.set(SAVE_KEY, JSON.stringify(snapshot));
  const recovered = new ProgressStore(storage, catalog);
  assert.equal(recovered.attempt.board.steps, 0);
  assert.equal(recovered.completeCount, 3);
  assert.equal(recovered.markExhausted(), false);
  recovered.replayFromStart();
  assert.equal(recovered.attempt.index, 0);
});

test('a seeded generator is reproducible and stays in range', () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  for (let i = 0; i < 10; i++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('legacy undo counter is ignored and removed on next save', () => {
  const levels = createCatalog(FIRST_LEVELS);
  const storage = new MemoryStorage();
  const game = new ProgressStore(storage, levels);
  for (const action of game.attempt.level.difficulty.reference) game.tap(action);
  game.save();
  const older = JSON.parse(storage.get(SAVE_KEY));
  older.active.undosUsed = 2;
  storage.set(SAVE_KEY, JSON.stringify(older));
  const saved = new ProgressStore(storage, levels);
  assert.equal(saved.attempt.board.won, true);
  saved.save();
  assert.equal(Object.hasOwn(JSON.parse(storage.get(SAVE_KEY)).active, 'undosUsed'), false);
  saved.restart();
  assert.deepEqual(saved.attempt.board, initialBoard(saved.attempt.level));
});

test('hint search yields without changing the board and reports budget separately from dead', () => {
  const level = parseLevel('hint-test', 1, ['a> . a', 'b> . b']);
  const board = initialBoard(level);
  const search = searchBoard(level, board, 100, 1);
  let result = search.next();
  assert.equal(result.done, false);
  while (!result.done) result = search.next();
  assert.deepEqual(result.value, solve(level));
  assert.deepEqual(board, initialBoard(level));
  assert.equal(searchBoard(level, board, 1, 1).next().value.status, 'unknown');
});
