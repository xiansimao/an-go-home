const assert = require('node:assert/strict');
const { test } = require('node:test');
const { CAMPAIGN, campaignScore } = require('../.dev/core/core/campaign.js');
const { initialBoard, move, solve } = require('../.dev/core/core/board.js');
const { parseLevelPack } = require('../.dev/core/core/level-pack.js');
const { createCatalog, parseLevel } = require('../.dev/core/core/levels.js');
const { roadGroups } = require('../.dev/core/core/roads.js');
const { ProgressStore } = require('../.dev/core/core/progress.js');
const { MemoryStorage } = require('../.dev/core/core/storage.js');
const { verifyOpeningAndDrafts, verifyPublished } = require('../scripts/dev/verify-campaign.cjs');

test('the campaign baseline contains no numbering gaps and reaches level 83', () => {
  let next = 1;
  for (const section of CAMPAIGN) {
    assert.equal(section.from, next);
    next = section.to + 1;
  }
  assert.equal(next, 84);
  assert.equal(CAMPAIGN[7].to, 29);
  assert.ok(campaignScore(8, 7) < campaignScore(9, 0));
  assert.deepEqual(verifyOpeningAndDrafts().map(level => level.id), [
    'window-01', 'window-07', 'window-13', 'window-19',
  ]);
  assert.equal(verifyPublished(1).length, 1);
});

test('campaign boards can exceed the old size and step caps through explicit config', () => {
  const rows = [
    'a> ' + Array(15).fill('.').join(' ') + ' a',
    ...Array(16).fill(Array(17).fill('.').join(' ')),
  ];
  const difficulty = { campaign: { block: 17, score: 8 }, par: 1, limit: 56 };
  const [level] = parseLevelPack([{ id: 'window-74', version: 13, rows, difficulty, floors: [] }]);
  assert.deepEqual([level.width, level.height, level.difficulty.limit], [17, 17, 56]);
  assert.deepEqual(solve(level), { status: 'solved', actions: ['p0'] });
  assert.throws(() => parseLevel('legacy', 1, rows, { limit: 56 }), /Invalid level dimensions/);
  assert.throws(() => parseLevelPack([{ id: 'window-70', version: 13, rows, difficulty }]), /Invalid campaign rule/);
});

test('near portals opt into shorter distances without changing the long portal default', () => {
  const rows = ['a> . . a'];
  const floor = { type: 'portal', id: 'near', intent: 'Short entrance', x: 1, y: 0, to: { x: 3, y: 0 }, uses: 1 };
  const level = { id: 'window-08', version: 1, rows, difficulty: { campaign: { block: 4, score: 8 } } };
  assert.throws(() => parseLevelPack([{ ...level, floors: [floor] }]), /Invalid special floor design/);
  const [near] = parseLevelPack([{ ...level, floors: [{ ...floor, variant: 'near' }] }]);
  assert.ok(move(near, initialBoard(near), 'p0').board.won);
});

test('a skill quota can be constrained in the exact search without changing a saved action', () => {
  const rows = ['b> * * . b'];
  const level = parseLevel('two-breaks', 1, rows, { skills: ['break'] });
  const result = solve(level);
  assert.equal(result.status, 'solved');
  const end = result.actions.reduce((board, input) => move(level, board, input).board, initialBoard(level));
  assert.equal(end.skillActions.break, 2);
  const capped = { ...level, difficulty: { ...level.difficulty, actionLimits: { allSkills: 1 } } };
  assert.equal(solve(capped).status, 'dead');
});

test('road grouping keeps the diagonal corner collision and still solves a separate track', () => {
  const level = parseLevel('diagonal-components', 1,
    ['a> . . . .','b> . . . .','. . . a b','. . . . .','c> . c . .'], {}, [
      { type: 'turn', x: 1, y: 0, degrees: 45, id: 'turn', uses: 1, intent: 'Diagonal road' },
    ], { roads: ['0,0 1,0 3,2','0,1 4,1 4,2','0,4 2,4'] });
  const groups = roadGroups(level, initialBoard(level));
  assert.deepEqual(groups.map(group => group.board.pieces.length), [2, 1]);
  const split = solve(level);
  const whole = solve({ ...level, difficulty: { actionLimits: {} } });
  assert.equal(split.status, 'solved');
  assert.equal(whole.status, 'solved');
  assert.equal(split.actions.length, whole.actions.length);
  assert.ok(split.actions.reduce((board, input) => move(level, board, input).board, initialBoard(level)).won);
});

test('integration practice saves both phases independently and cannot advance the level early', () => {
  const version = 13;
  const [main] = parseLevelPack([{ id: 'window-02', version, rows: ['a> . a'],
    difficulty: { campaign: { block: 2, score: 8 } },
    practice: { rows: ['b . b<'], difficulty: { isTutorial: true, guide: '点小熊往左走', limit: 4, reference: ['p0'] } },
  }]);
  const starting = parseLevel('window-01', version, ['a> a']);
  const catalog = createCatalog([starting, main]);
  const storage = new MemoryStorage();
  const game = new ProgressStore(storage, catalog);
  game.tap('p0');
  assert.ok(game.advance());
  assert.equal(game.attempt.practice, true);
  assert.equal(game.enterMainBoard(), false);
  game.tap('p0');
  assert.equal(game.advance(), false);
  assert.equal(game.best, undefined);
  assert.equal(game.completeCount, 1);
  assert.ok(game.save());
  const restored = new ProgressStore(storage, catalog);
  assert.equal(restored.attempt.practice, true);
  assert.ok(restored.enterMainBoard());
  assert.equal(restored.attempt.index, 1);
  assert.equal(restored.attempt.level.pieces[0].kind, 'a');
  assert.ok(restored.save());
  const official = new ProgressStore(storage, catalog);
  assert.equal(official.attempt.practice, false);
  assert.equal(official.attempt.board.steps, 0);
  official.restart();
  assert.equal(official.attempt.practice, false);
  official.tap('p0');
  assert.equal(official.completeCount, 2);
});
