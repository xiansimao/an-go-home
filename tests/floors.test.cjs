const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initialBoard, move, solve } = require('../.dev/core/core/board.js');
const { parseLevel } = require('../.dev/core/core/levels.js');
const { parseLevelPack } = require('../.dev/core/core/level-pack.js');

const demo = (rows, floors) => parseLevel('demo', 1, rows, {}, floors);
const portal = { x: 1, y: 0, type: 'portal', to: { x: 3, y: 0 } };
const mud = { x: 2, y: 0, type: 'mud' };
const spring = { x: 2, y: 1, type: 'spring', direction: '^', distance: 2 };

test('portal may jump past a wall directly to a matching house', () => {
  const level = demo(['a> . # a'], [portal]);
  const result = move(level, initialBoard(level), 'p0');
  assert.equal(result.board.won, true);
  assert.deepEqual(result.effect, { floor: portal, redirected: true });
  assert.deepEqual(solve(level).actions, ['p0']);
});

test('occupied portal exits stop at the entrance and traversal never chains', () => {
  const occupied = demo(['a> . . b< a b'], [portal]);
  const blocked = move(occupied, initialBoard(occupied), 'p0');
  assert.equal(blocked.to.x, 1);
  assert.equal(blocked.effect.redirected, false);
  const second = { x: 3, y: 0, type: 'turn', degrees: 180 };
  const transit = demo(['a> . # . a'], [portal, second]);
  const result = move(transit, initialBoard(transit), 'p0');
  assert.equal(result.to.x, 3);
  assert.equal(result.to.direction, '>');
  assert.equal(result.board.steps, 1);
});

test('spring respects obstructions and keeps the animal direction', () => {
  const level = demo(['. . a .', 'a> . . .'], [spring]);
  const result = move(level, initialBoard(level), 'p0');
  assert.equal(result.board.won, true);
  assert.equal(result.to.direction, '>');
  const blocked = demo(['. . # a', 'a> . . .'], [spring]);
  const stopped = move(blocked, initialBoard(blocked), 'p0');
  assert.deepEqual([stopped.to.x, stopped.to.y, stopped.effect.redirected], [2, 1, false]);
});

test('mud changes the stop point without charging an extra step', () => {
  const level=demo(['a> . . . a'],[mud]);
  const result=move(level,initialBoard(level),'p0');
  assert.equal(result.to.x,1);
  assert.equal(result.board.steps,1);
  assert.deepEqual(result.blockedBy,mud);
});

test('a spring adjacent to the starting position needs a run-up',()=>{
  const level=demo(['. a . .','a> . . .'],[{...spring,x:1}]);
  const result=move(level,initialBoard(level),'p0');
  assert.equal(result.to.x,3);
  assert.equal(result.effect,undefined);
});

test('floor and tutorial metadata are validated', () => {
  const rows = ['a> . # . a'];
  for (const floors of [
    [portal, portal], [{ ...portal, x: 0 }], [{ ...portal, x: 4 }],
    [{ ...portal, to: { x: 2, y: 0 } }], [{ ...portal, to: { x: 5, y: 0 } }],
    [{ ...portal, to: { x: 1, y: 0 } }], [{ ...mud, x: 1, extraSteps: 4 }],
    [{ ...spring, x: 1, y: 0, direction: 'east' }],
  ]) assert.throws(() => demo(rows, floors), /special floor/);
  assert.throws(() => parseLevel('bad', 1, rows, { isTutorial: true }), /difficulty/);
});

test('a spring with the same direction is an ordinary traversable tile', () => {
  const level = demo(['a> . . a'], [ { ...spring, x: 1, y: 0, direction: '>' } ]);
  const result = move(level, initialBoard(level), 'p0');
  assert.equal(result.effect, undefined);
  assert.equal(result.board.won, true);
});

test('rotators stop the move and update the direction for the next input', () => {
  for (const [degrees, direction] of [[90, 'v'], [180, '<'], [270, '^']]) {
    const level = demo(['a> . . a', '. . . .'], [{ type: 'turn', x: 1, y: 0, degrees }]);
    const turned = move(level, initialBoard(level), 'p0');
    assert.deepEqual([turned.to.x, turned.to.y, turned.to.direction, turned.board.steps], [1, 0, direction, 1]);
    if (degrees === 90) {
      const onward = move(level, turned.board, 'p0');
      assert.deepEqual([onward.to.x, onward.to.y, onward.to.direction], [1, 1, 'v']);
    }
  }
});

test('published terrain requires an intent and a long portal across rows', () => {
  const source = { id: 'example', version: 1, rows: ['a> . . #', '. . . a', '. . . .'],
    difficulty: { hint: '观察传送落点' } };
  const authored = { x: 1, y: 0, type: 'portal', to: { x: 3, y: 2 }, intent: '把动物送到另一条小路' };
  assert.equal(parseLevelPack([{ ...source, floors: [authored] }])[0].floors.length, 1);
  for (const floor of [{ ...authored, intent: '' }, { ...authored, to: { x: 2, y: 0 } },
    { ...authored, to: { x: 2, y: 1 } }]) {
    assert.throws(() => parseLevelPack([{ ...source, floors: [floor] }]), /special floor design/);
  }
});

test('all seven clockwise turns use integer headings without inventing a fractional landing', () => {
  const cases = [[45, '↘'], [90, 'v'], [135, '↙'], [180, '<'], [225, '↖'], [270, '^'], [315, '↗']];
  for (const [degrees, heading] of cases) {
    const level = parseLevel('eight-way', 1, ['. . . . .', 'a> . . . .', '. . . . a'],
      {}, [{ type: 'turn', x: 2, y: 1, degrees }]);
    const next = move(level, initialBoard(level), 'p0');
    assert.deepEqual([next.to.x, next.to.y, next.to.direction], [2, 1, heading]);
    assert.equal(next.board.steps, 1);
  }
});

test('diagonal movement shares real grid traversal with the solver and stops before either blocked flank', () => {
  const clear = parseLevel('diag', 1, ['a↘ . .', '. . .', '. . a']);
  assert.deepEqual(solve(clear), { status: 'solved', actions: ['p0'] });
  for (const rows of [['a↘ # .', '. . .', '. . a'], ['a↘ . .', '# . .', '. . a']]) {
    const blocked = parseLevel('corner', 1, rows);
    assert.equal(move(blocked, initialBoard(blocked), 'p0').status, 'blocked');
    assert.equal(solve(blocked).status, 'dead');
  }
  const late = parseLevel('corner-stop', 1, ['a↘ . . .', '. a # .', '. . . .', '. . . .']);
  const moved = move(late, initialBoard(late), 'p0');
  assert.deepEqual([moved.to.x, moved.to.y, moved.board.steps], [1, 1, 1]);
});

test('portal, spring and fork resolve only the first matching diagonal encounter', () => {
  const level = parseLevel('diagonal-teleport', 1, [
    'a↘ . . . .', '. . . . .', '. . . . .', '. . . . .', '. . . . a',
  ], {}, [
    { type: 'portal', id: 'portal', x: 1, y: 1, to: { x: 3, y: 3 }, uses: 1, intent: 'Reach corner' },
    { type: 'turn', id: 'turn', x: 3, y: 3, degrees: 45, uses: 1, intent: 'No chaining' },
  ]);
  const m = move(level, initialBoard(level), 'p0');
  assert.deepEqual([m.to.x, m.to.y, m.to.direction, m.board.remaining.turn], [3, 3, '↘', 1]);
  const spring = parseLevel('diag-runway', 1, [
    'a↘ . . . .', '. . . . .', '. . . . a', '. . . . .',
  ], {}, [
    { type: 'spring', x: 1, y: 1, direction: '>', distance: 2 },
    { type: 'spring', x: 2, y: 2, direction: '>', distance: 2 },
  ]);
  const launched = move(spring, initialBoard(spring), 'p0');
  assert.deepEqual([launched.approach, launched.effect.floor.x, launched.to.x, launched.to.y], [2, 2, 4, 2]);
  const fork = parseLevel('diag-fork', 1, [
    'a↘ . . .', '. . . a', '. . . .', '. . . .',
  ], {}, [{ type: 'fork', x: 1, y: 1, id: 'junction', uses: 1, intent: 'Directional route',
    exits: { '↘': { to: { x: 3, y: 1 }, facing: 'v' }, '>': { to: { x: 2, y: 2 }, facing: '^' } },
  }]);
  assert.equal(move(fork, initialBoard(fork), 'p0').to.locked, true);
});
