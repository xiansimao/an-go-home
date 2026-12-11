const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parseLevel } = require('../.dev/core/core/levels.js');
const { initialBoard, move, solve } = require('../.dev/core/core/board.js');
const { ProgressStore } = require('../.dev/core/core/progress.js');
const { MemoryStorage } = require('../.dev/core/core/storage.js');

test('jump crosses mud for one step but cannot land there', () => {
  const l=parseLevel('demo',1,['a> . . a'],{skills:['jump'],limit:2},[{type:'mud',x:1,y:0}]);
  const start=initialBoard(l);
  assert.equal(move(l,start,'p0').status,'blocked');
  const jump=move(l,start,'p0!');
  assert.equal(jump.crossed.type,'mud');
  assert.equal(jump.board.steps,1);
  assert.equal(move(l,jump.board,'p0').board.won,true);
  assert.equal(solve({...l,difficulty:{...l.difficulty,limit:1}}).status,'dead');
  const wet=parseLevel('demo',1,['a> . . a'],{skills:['jump']},[{type:'mud',x:2,y:0}]);
  assert.equal(move(wet,initialBoard(wet),'p0!').status,'blocked');
});

test('break costs one step, stays in place and is replayed on resume', () => {
  const level = parseLevel('window-01', 1, ['b> * . b'], { skills: ['break'], limit: 2 });
  const storage = new MemoryStorage();
  const catalog = { size: 1, get: () => level };
  const run = new ProgressStore(storage, catalog);
  const strike = run.tap('p0!');
  assert.equal(strike.to.x, 0);
  assert.equal(strike.board.steps, 1);
  assert.equal(strike.board.obstacles.length, 0);
  assert.equal(run.tap('p0!').status, 'blocked');
  run.save();
  assert.equal(ProgressStore.savedIndex(storage, 1), 0);
  const restored = new ProgressStore(storage, catalog);
  assert.deepEqual(restored.attempt.actions, ['p0!']);
  assert.equal(restored.attempt.board.obstacles.length, 0);
  assert.equal(restored.tap('p0').board.won, true);
});
