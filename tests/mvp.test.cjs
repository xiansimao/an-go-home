const assert = require('node:assert/strict');
const { test } = require('node:test');
const { initialBoard, move, solve } = require('../.dev/core/core/board.js');
const { createCatalog, FIRST_LEVELS } = require('../.dev/core/core/levels.js');
const { LEVEL_COUNT, parseLevelPack } = require('../.dev/core/core/level-pack.js');
const { ProgressStore, SAVE_KEY } = require('../.dev/core/core/progress.js');
const { MemoryStorage } = require('../.dev/core/core/storage.js');
const { LocalTelemetry, EVENTS, EVENT_CACHE, EVENT_LIMIT } = require('../.dev/core/platform/telemetry.js');
const { mockServices } = require('../.dev/core/platform/services.js');
const { BASELINE } = require('../.dev/core/platform/config.js');

const extra = parseLevelPack(require('../assets/levels-extra/ordinary.json'));
const proof = [...FIRST_LEVELS, ...extra].map(level => level.difficulty.reference);
const catalog = () => createCatalog(FIRST_LEVELS, LEVEL_COUNT);

function finishPractice(run) {
  if (!run.attempt.practice) return;
  for (const action of run.attempt.level.difficulty.reference) run.tap(action);
  assert.ok(run.attempt.board.won);
  assert.equal(run.best, undefined);
  assert.ok(run.enterMainBoard());
}

test('home distinguishes an empty slot from a saved first level and commits a fresh game explicitly', () => {
  const storage = new MemoryStorage();
  const levels = catalog();
  assert.equal(ProgressStore.savedIndex(storage, LEVEL_COUNT), undefined);
  const existing = new ProgressStore(storage, levels);
  for (const action of proof[0]) existing.tap(action);
  existing.save();
  assert.equal(ProgressStore.savedIndex(storage, LEVEL_COUNT), 0);
  storage.set('window-order.audio', '{"muted":true}');
  const fresh = ProgressStore.newGame(storage, levels);
  assert.equal(fresh.installId, existing.installId);
  assert.equal(fresh.completeCount, 0);
  assert.equal(new ProgressStore(storage, levels).attempt.board.won, true);
  assert.equal(fresh.save(), true);
  assert.equal(new ProgressStore(storage, levels).attempt.board.won, false);
  assert.equal(storage.get('window-order.audio'), '{"muted":true}');
  storage.set(SAVE_KEY, '{"schemaVersion":1,"active":{"index":0}}');
  assert.equal(ProgressStore.savedIndex(storage, LEVEL_COUNT), undefined);
});

test('all authored boards have a verified solution and support a full replay loop', () => {
  const levels = catalog();
  assert.equal(levels.get(3), undefined);
  assert.throws(() => levels.append(extra.slice(1)));
  levels.append(extra);
  assert.throws(() => levels.append(extra));

  const storage = new MemoryStorage();
  const run = new ProgressStore(storage, levels);
  for (let i = 0; i < LEVEL_COUNT; i++) {
    finishPractice(run);
    const revised = run.attempt.level.difficulty.campaign ?? run.attempt.level.difficulty.chapter;
    const result = solve(run.attempt.level, undefined, 120000);
    assert.equal(result.status, 'solved', run.attempt.level.id);
    const expected = proof[i];
    if (!revised) assert.equal(run.attempt.level.difficulty.limit, Math.min(50, i + 6));
    const optimized = result.actions.reduce((board, step) => move(run.attempt.level, board, step).board, run.attempt.board);
    assert.equal(optimized.steps, run.attempt.level.difficulty.par ?? 1);
    const { par, highlight } = run.attempt.level.difficulty;
    if (par !== undefined) assert.ok(par >= expected.length);
    if (highlight) assert.equal(highlight, expected[0].replace('!', ''));
    const used = new Set();
    const usedSkills = new Set();
    const links = new Set();
    const turns = new Set();
    const cleared = new Map();
    for (const action of expected) {
      const before = run.attempt.board;
      const moved = run.tap(action);
      assert.equal(moved.status, 'moved');
      if (moved.skill) usedSkills.add(moved.skill);
      if (moved.crossed && moved.skill === 'jump') links.add('jump-mud');
      if (moved.broken) cleared.set(moved.from.id, moved.broken);
      if (moved.skill && turns.has(moved.from.id)) links.add('turn-skill');
      if (moved.effect?.floor.type === 'turn') turns.add(moved.from.id);
      const relevant = moved.effect?.floor ?? moved.blockedBy;
      if (relevant && !revised) {
        const without = { ...run.attempt.level, floors: run.attempt.level.floors.filter(item => item !== relevant) };
        const ordinary = move(without, before, action);
        assert.equal(ordinary.status, 'moved');
        assert.ok(ordinary.to.x !== moved.to.x || ordinary.to.y !== moved.to.y || ordinary.to.direction !== moved.to.direction,
          run.attempt.level.id + ' ' + relevant.type);
        if (relevant.type === 'portal') assert.equal(moved.to.locked, false);
        if (relevant.type === 'spring') {
          assert.ok(moved.approach >= 2);
          assert.equal(Math.abs(moved.to.x - relevant.x) + Math.abs(moved.to.y - relevant.y), relevant.distance);
          const crate = cleared.get(moved.from.id);
          if (crate && Math.abs(crate.x - relevant.x) + Math.abs(crate.y - relevant.y) < moved.approach &&
              (moved.from.x === relevant.x ? crate.x === relevant.x : crate.y === relevant.y)) links.add('break-spring');
        }
        used.add(relevant);
      }
    }
    assert.equal(run.attempt.board.won, true);
    assert.equal(run.best, run.attempt.board.steps);
    if (!revised) assert.equal(used.size, run.attempt.level.floors.length, run.attempt.level.id);
    assert.deepEqual(Array.from(usedSkills).sort(), [...(run.attempt.level.difficulty.skills ?? [])].sort());
    if (!revised) assert.deepEqual([...links].sort(), [...(run.attempt.level.difficulty.links ?? [])].sort(), run.attempt.level.id);
    assert.equal(run.attempt.board.steps, optimized.steps);
    if (par !== undefined) assert.ok(run.attempt.board.steps <= par);
    assert.equal(run.advance(), i !== LEVEL_COUNT - 1);
  }
  assert.equal(run.markExhausted(), true);
  assert.equal(run.markExhausted(), false);
  run.save();
  const restored = new ProgressStore(storage, levels);
  assert.equal(restored.attempt.board.won, true);
  assert.equal(restored.markExhausted(), false);
  restored.replayFromStart();
  assert.equal(restored.attempt.index, 0);
  assert.equal(restored.completeCount, LEVEL_COUNT);
});

test('the legacy tail retains its six-level terrain and mandatory skill cadence', () => {
  const all = [...FIRST_LEVELS, ...extra].filter(level => !level.difficulty.chapter && !level.difficulty.campaign);
  const ground = ['portal', 'mud', 'spring', 'turn'];
  const skills = ['jump', 'break'];
  const required = new Map();
  for (const level of all) {
    const need = new Set();
    for (const skill of level.difficulty.skills ?? []) {
      const difficulty = { ...level.difficulty, skills: level.difficulty.skills.filter(item => item !== skill) };
      assert.equal(solve({ ...level, difficulty }, undefined, 120000).status, 'dead', level.id + ' ' + skill);
      need.add(skill);
    }
    required.set(level.id, need);
  }
  for (let i=0;i<all.length;i++) {
    const level=all[i];
    assert.ok(level.floors.length >= 2 && level.floors.length <= 5, level.id);
    const springs=level.floors.filter(f=>f.type==='spring');
    assert.equal(new Set(springs.map(f=>f.direction)).size,springs.length,level.id);
    if(i+6>all.length)continue;
    const window=all.slice(i,i+6);
    for(const kind of ground)assert.ok(window.filter(l=>l.floors.some(f=>f.type===kind)).length>=2,level.id+' '+kind);
    for(const k of skills)assert.ok(window.filter(l=>required.get(l.id).has(k)).length>=2,level.id+' '+k);
  }
  assert.deepEqual([...new Set(all.flatMap(l=>l.floors.filter(f=>f.type==='turn').map(f=>f.degrees)))].sort(),[180,270,90]);
});

test('subpack restore and version invalidation preserve prior results', () => {
  const storage = new MemoryStorage();
  const full = catalog();
  full.append(extra);
  const run = new ProgressStore(storage, full);
  const firstMultiStepSubpackLevel = 5;
  for (let i = 0; i < firstMultiStepSubpackLevel; i++) {
    finishPractice(run);
    proof[i].forEach(action => run.tap(action));
    run.advance();
  }
  run.tap(proof[firstMultiStepSubpackLevel][0]);
  run.save();
  assert.equal(ProgressStore.savedIndex(storage, LEVEL_COUNT), firstMultiStepSubpackLevel);
  assert.equal(new ProgressStore(storage, catalog()).attempt.index, 0);
  assert.equal(new ProgressStore(storage, full).attempt.board.steps, 1);
  const snapshot = JSON.parse(storage.get(SAVE_KEY));
  snapshot.active.version = 99;
  storage.set(SAVE_KEY, JSON.stringify(snapshot));
  const stale = new ProgressStore(storage, full);
  assert.equal(stale.attempt.index, firstMultiStepSubpackLevel);
  assert.equal(stale.attempt.board.steps, 0);
  assert.equal(stale.completeCount, firstMultiStepSubpackLevel);
});

test('local telemetry stays bounded, deduplicated, and free of remote calls', () => {
  const storage = new MemoryStorage();
  const log = new LocalTelemetry(storage, { install_id: 'install-test' });
  for (let index = 0; index < EVENT_LIMIT + 10; index++) {
    log.record(EVENTS.turn, { step_count: index });
  }
  assert.equal(log.flush(), true);
  const items = JSON.parse(storage.get(EVENT_CACHE));
  assert.equal(items.length, EVENT_LIMIT);
  assert.equal(items[0].step_count, 10);
  assert.equal(items[0].install_id, 'install-test');
  assert.equal(new Set(items.map(item => item.event_id)).size, EVENT_LIMIT);
  storage.set(EVENT_CACHE, JSON.stringify([items[0], items[0], { event_id: 'bad' }]));
  const reopened = new LocalTelemetry(storage, { install_id: 'install-test' });
  reopened.flush();
  assert.deepEqual(JSON.parse(storage.get(EVENT_CACHE)), [items[0]]);
});

test('baseline has no daily, share, or ad entry and mocks fail closed', async () => {
  assert.deepEqual(BASELINE.features, { daily: false, share: false, rewarded: false });
  assert.equal(await mockServices.share({ levelId: 'window-01', levelVersion: 1, steps: 1 }), 'unavailable');
  assert.equal(await mockServices.requestRewardedVideo({ placement: 'none', attemptId: 'none' }), 'unavailable');
});

test('scores from replaced boards stay in history and do not set a new best', () => {
  const storage = new MemoryStorage();
  const full = catalog();
  full.append(extra);
  storage.set(SAVE_KEY, JSON.stringify({
    schemaVersion: 1, installId: 'install-history', completed: { 'window-05': 3 },
    exhausted: true, exhaustedLevelCount: 12,
    active: { index: 4, id: 'attempt-old', version: 1, levelId: 'window-05', actions: ['p1'] },
  }));
  const game = new ProgressStore(storage, full);
  assert.equal(game.attempt.index, 4);
  assert.equal(game.attempt.board.steps, 0);
  assert.equal(game.best, undefined);
  assert.equal(game.snapshot().exhausted, false);
  for (const step of proof[4]) game.tap(step);
  const { version } = game.attempt.level;
  assert.equal(game.best, proof[4].length);
  assert.deepEqual(game.snapshot().completed, { 'window-05': 3, ['window-05@' + version]: proof[4].length });
});

test('completed final levels from older packs advance into the extension', () => {
  const storage = new MemoryStorage();
  const full = catalog();
  full.append(extra);
  for (const oldCount of [30, 50]) {
    const level = full.get(oldCount - 1);
    storage.set(SAVE_KEY, JSON.stringify({
      schemaVersion: 1, installId: 'install-old-run', completed: { [level.id]: proof[oldCount - 1].length },
      exhausted: true, exhaustedLevelCount: oldCount,
      active: { index: oldCount - 1, id: 'attempt-old-run', version: level.version, levelId: level.id,
        actions: proof[oldCount - 1] },
    }));
    const game = new ProgressStore(storage, full);
    assert.equal(game.attempt.level.id, level.id);
    assert.equal(game.attempt.board.won, true);
    assert.equal(game.snapshot().exhausted, false);
    assert.equal(game.advance(), true);
    assert.equal(game.attempt.level.id, 'window-' + (oldCount + 1));
  }
});
