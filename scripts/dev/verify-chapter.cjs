const assert = require('node:assert/strict');
const { initialBoard, isCaged, isPressed, move, solve } = require('../../.dev/core/core/board.js');
const { FIRST_LEVELS } = require('../../.dev/core/core/levels.js');
const { parseLevelPack } = require('../../.dev/core/core/level-pack.js');

const SEARCH_LIMIT = 120000;
const LESSONS = ['slide', 'mud', 'portal', 'spring', 'turn', 'fork', 'jump', 'break'];
const TERRAIN = ['portal', 'spring', 'turn', 'mud'];
const REUSED = LESSONS.slice(1);

function successor(level, board, input) {
  const result = move(level, board, input);
  assert.equal(result.status, 'moved', level.id + ' invalid reference input ' + input);
  return result;
}

function search(level, board) {
  const result = solve(level, board, SEARCH_LIMIT);
  assert.notEqual(result.status, 'unknown', level.id + ' search limit reached');
  return result;
}

function impact(result) {
  const floor = result.effect?.floor;
  return result.blockedBy ?? result.crossed ??
    (result.effect?.redirected || floor?.type === 'turn' ? floor : undefined);
}

function replay(level) {
  let board = initialBoard(level);
  const trace = [];
  for (const input of level.difficulty.reference) {
    const from = board;
    const transition = successor(level, from, input);
    board = transition.board;
    trace.push({ from, transition, input, floor: impact(transition) });
    for (const floor of level.floors) {
      assert.equal(board.remaining[floor.id], from.remaining[floor.id] -
        Number(floor === impact(transition)), level.id + ' incorrect terrain charge ' + floor.id);
    }
  }
  assert.ok(board.won, level.id + ' reference failed to finish');
  return trace;
}

function compare(level, trial, length, label) {
  const result = search(trial);
  const replacement = result.status === 'solved' ? result.actions.length : null;
  assert.ok(replacement === null || replacement > length,
    level.id + ' ' + label + ' can be removed without increasing the shortest solution');
  return replacement;
}

function dependencyDepth(level, trace, length) {
  const edges = [];
  for (const rule of level.partnerships) {
    compare(level, { ...level, partnerships: level.partnerships.map(item =>
      item === rule ? { ...item, piece: '__disabled__' } : item) }, length, rule.id);
    if (rule.type === 'cage') {
      const index = trace.findIndex(step => step.transition.opened === rule.opens);
      assert.ok(index >= 0, level.id + ' missed cage activation');
      assert.ok(isCaged(level, trace[index].from, rule.opens), level.id + ' cage was already open');
      assert.ok(trace.findIndex(step => step.transition.from.id === rule.opens) > index,
        level.id + ' cage target moved before release');
      edges.push({ from: rule.piece, to: rule.opens, index });
    } else {
      const index = trace.findIndex(step =>
        step.floor?.id === rule.floor && step.transition.from.id !== rule.piece);
      assert.ok(index >= 0 && isPressed(trace[index].from, rule), level.id + ' missed partner crossing');
      assert.ok(trace.slice(0, index).some(step =>
        !isPressed(step.from, rule) && isPressed(step.transition.board, rule)), level.id + ' missed the press action');
      edges.push({ from: rule.piece, to: trace[index].transition.from.id, index });
    }
  }
  const reached = new Map();
  // Chronological edges allow a released animal to help its rescuer later.
  for (const edge of edges.sort((a, b) => a.index - b.index)) {
    reached.set(edge.to, Math.max(reached.get(edge.to) ?? 0, 1 + (reached.get(edge.from) ?? 0)));
  }
  return Math.min(3, Math.max(0, ...reached.values()));
}

function nextMoves(level, board) {
  return board.pieces.flatMap(piece => [piece.id, piece.id + '!'])
    .map(input => move(level, board, input)).filter(result => result.status === 'moved');
}

function routeChoices(level, trace) {
  const choices = [];
  for (const fork of level.floors.filter(floor => floor.type === 'fork')) {
    const openings = new Map();
    for (const step of trace) {
      if (step.floor !== fork) continue;
      const options = nextMoves(level, step.from).filter(option => impact(option) === fork);
      for (const option of options) {
        const destination = option.to.x + ',' + option.to.y + ',' + option.to.direction;
        const result = search(level, option.board);
        openings.set(option.from.direction, {
          destination, remaining: result.status === 'solved' ? result.actions.length : null,
        });
      }
      if (new Set([...openings.values()].map(route => route.destination)).size >= 2 &&
          new Set([...openings.values()].map(route => route.remaining)).size >= 2) break;
      openings.clear();
    }
    assert.ok(openings.size >= 2, level.id + ' fork has no decision with different consequences ' + fork.id);
    choices.push({ id: fork.id, routes: Object.fromEntries(openings) });
  }
  return choices;
}

function checkShortestDecisions(level, length) {
  const minimum = level.pieces.map(() => ({ decisions: Infinity, movements: Infinity }));
  const indexById = new Map(level.pieces.map((piece, index) => [piece.id, index]));
  let visited = 0;
  function visit(board, stats) {
    assert.ok(++visited < SEARCH_LIMIT, level.id + ' per-animal proof exceeded search limit');
    if (board.steps === length) {
      if (board.won) stats.forEach((stat, index) => {
        minimum[index].decisions = Math.min(minimum[index].decisions, stat.decisions);
        minimum[index].movements = Math.min(minimum[index].movements, stat.movements);
      });
      return;
    }
    for (const next of nextMoves(level, board)) {
      const index = indexById.get(next.from.id);
      const after = stats.slice();
      after[index] = {
        decisions: stats[index].decisions + Number(Boolean(impact(next) || next.opened ||
          next.plate === 'pressed' || next.skill)),
        movements: stats[index].movements + Number(next.from.x !== next.to.x || next.from.y !== next.to.y),
      };
      visit(next.board, after);
    }
  }
  visit(initialBoard(level), minimum.map(() => ({ decisions: 0, movements: 0 })));
  assert.ok(minimum.every(item => Number.isFinite(item.decisions) && item.decisions >= 3 && item.movements >= 4),
    level.id + ' a shortest solution includes an animal with too few decisions or movements');
  return minimum;
}

function assess(level) {
  const { chapter, limit, par, reference, skills = [] } = level.difficulty;
  assert.ok(chapter && limit && reference);
  const shortest = search(level);
  assert.equal(shortest.status, 'solved', level.id);
  const length = shortest.actions.length;
  assert.equal(par, length, level.id + ' shortest length does not match par');
  assert.equal(reference.length, length, level.id + ' reference is not a shortest solution');
  const trace = replay(level);
  const used = {};
  const evidence = {};
  assert.equal(level.walls.length, 0, level.id + ' unused fixed walls');
  assert.equal(level.obstacles.length, level.obstacleDesign.length, level.id + ' obstacle design missing');
  for (const floor of level.floors) {
    assert.ok(floor.id && floor.uses && trace.some(step => step.floor === floor), level.id + ' unused terrain ' + floor.id);
    evidence[floor.id] = compare(level, { ...level, floors: level.floors.filter(item => item !== floor) },
      length, floor.id);
    used[floor.type] = (used[floor.type] ?? 0) + 1;
  }
  for (const skill of skills) {
    assert.ok(trace.some(step => step.transition.skill === skill), level.id + ' unused skill ' + skill);
    evidence[skill] = compare(level, { ...level, difficulty: { ...level.difficulty,
      skills: skills.filter(item => item !== skill) } }, length, skill);
    used[skill] = 1;
  }
  const depth = dependencyDepth(level, trace, length);
  assert.equal(chapter.depth, depth, level.id + ' dependency depth');
  assert.equal(chapter.score, 4 * length + depth, level.id + ' difficulty score');
  const isChallenge = chapter.phase === 'challenge';
  if (isChallenge) assert.ok(depth >= 1, level.id + ' no necessary cross-animal dependency');
  const branches = isChallenge || (chapter.phase === 'integration' && chapter.lesson === 'fork') ?
    routeChoices(level, trace) : [];
  if (isChallenge) {
    const count = branches.reduce((n, fork) => n + Object.keys(fork.routes).length, 0);
    assert.ok(count >= 1 && count <= 3, level.id + ' branch count');
  }
  return { id: level.id, theme: chapter.theme, phase: chapter.phase, lesson: chapter.lesson,
    width: level.width, height: level.height, animals: level.pieces.length, length, limit,
    slack: limit - length, score: chapter.score, depth, buffer: chapter.buffer, used, evidence, branches,
    minimum: isChallenge ? checkShortestDecisions(level, length) : undefined };
}

function verifyChapter() {
  const pack = require('../../assets/levels-extra/ordinary.json');
  const levels = [...FIRST_LEVELS, ...parseLevelPack(pack)];
  const chapter = levels.filter(level => level.difficulty.chapter);
  assert.ok(chapter.length >= 20, 'First slice incomplete');
  chapter.forEach((level, index) => assert.equal(level, levels[index], 'Chapter levels must be contiguous'));
  const rows = chapter.map(assess);
  const counts = Object.fromEntries(TERRAIN.map(type => [type, rows.reduce((sum, row) => sum + (row.used[type] ?? 0), 0)]));
  assert.ok(Math.max(...Object.values(counts)) - Math.min(...Object.values(counts)) <= 2, 'Terrain imbalance');

  for (const [index, row] of rows.entries()) {
    const previous = rows[index - 1];
    if (previous) assert.ok(row.length >= previous.length && row.score >= previous.score, row.id + ' descending difficulty');
    const expected = index === 0 ? 5 : row.length + (row.buffer ? 6 : 3);
    assert.equal(row.limit, expected, row.id + ' step allowance');
    if (index < 16) {
      const lesson = LESSONS[Math.floor(index / 2)];
      const lone = index % 2 === 0;
      assert.equal(row.phase, lone ? 'lesson' : 'integration', row.id + ' lesson order');
      assert.equal(row.lesson, lesson);
      assert.equal(Boolean(chapter[index].difficulty.isTutorial), lone);
      if (lone) {
        assert.deepEqual(Object.keys(row.used), lesson === 'slide' ? [] : [lesson], row.id + ' mixed lesson');
        assert.equal(row.animals, 1);
        assert.equal(row.depth, 0);
        assert.ok(Object.values(row.used).every(count => count === 1), row.id + ' too many tutorial encounters');
      } else {
        assert.ok(Object.keys(row.used).every(key => LESSONS.indexOf(key) <= LESSONS.indexOf(lesson)) &&
          Object.keys(row.used).length <= 2, row.id + ' integration teaches more than one new thing');
        if (lesson !== 'slide') assert.ok(row.used[lesson], row.id + ' missing the preceding lesson');
      }
    } else assert.equal(row.phase, 'challenge');
  }
  const buffers = rows.flatMap((row, index) => row.buffer ? [index + 1] : []);
  buffers.forEach((at, index) => {
    const row = rows[at - 1];
    const previous = rows[at - 2];
    assert.ok(previous && row.score - previous.score <= 4 && row.slack >= previous.slack + 2, row.id + ' not a real buffer');
    if (index > 0) assert.ok(at - buffers[index - 1] >= 5 && at - buffers[index - 1] <= 7, row.id + ' buffer spacing');
  });
  for (const required of REUSED) {
    const introduction = rows.findIndex(row => row.phase === 'lesson' && row.lesson === required);
    assert.ok(rows.slice(introduction + 1).some(row => row.used[required]), required + ' has no follow-up');
  }
  const challenges = rows.filter(row => row.phase === 'challenge');
  let windows = 0;
  for (let i = 0; i + 10 <= challenges.length; i++, windows++) {
    const window = challenges.slice(i, i + 10);
    for (const item of REUSED) {
      assert.ok(window.filter(row => row.used[item]).length >= 2, window[0].id + ' reuse window missing ' + item);
    }
  }
  return { count: rows.length, legacy: levels.length - rows.length, counts, buffers,
    reuse: { checkedWindows: windows, availableChallenges: challenges.length, windowLength: 10 }, rows };
}

module.exports = { verifyChapter };
if (require.main === module) {
  const result = FIRST_LEVELS[1].difficulty.campaign ?
    require('./verify-campaign.cjs').verifyPublished(29) : verifyChapter();
  console.log(JSON.stringify(result, null, process.argv.includes('--json') ? 2 : 0));
}
