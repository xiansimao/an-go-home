const assert = require('node:assert/strict');
const { CAMPAIGN, campaignScore } = require('../../.dev/core/core/campaign.js');
const { FIRST_LEVELS } = require('../../.dev/core/core/levels.js');
const { parseLevelPack } = require('../../.dev/core/core/level-pack.js');
const { initialBoard, isCaged, isPressed, move, solve } = require('../../.dev/core/core/board.js');
const { roadGroups } = require('../../.dev/core/core/roads.js');

const SEARCH_LIMIT = 300000;
const equalPoint = (a, b) => a.x === b.x && a.y === b.y;

function effect(result) {
  if (result.blockedBy || result.crossed) return result.blockedBy ?? result.crossed;
  return result.effect?.redirected || result.effect?.floor.type === 'turn' ? result.effect.floor : undefined;
}

function replay(level, actions) {
  let board = initialBoard(level);
  return actions.map(input => {
    const before = board;
    const result = move(level, before, input);
    assert.equal(result.status, 'moved', level.id + ' invalid reference action ' + input);
    board = result.board;
    return { before, result, input, floor: effect(result) };
  });
}

function shortest(level, baseline) {
  const result = solve(level, undefined, SEARCH_LIMIT);
  assert.notEqual(result.status, 'unknown', level.id + ' search exceeded its resource limit');
  if (baseline !== undefined) {
    assert.ok(result.status === 'dead' || result.actions.length > baseline,
      level.id + ' still has a solution within ' + baseline + ' actions');
  }
  return result.status === 'solved' ? result.actions.length : null;
}

function verifyLesson(level, section) {
  assert.ok(section.tutorial, level.id + ' requires the challenge acceptance checks');
  const { difficulty } = level;
  assert.equal(difficulty.campaign?.block, section.number, level.id + ' wrong block');
  assert.equal(difficulty.isTutorial, true, level.id + ' tutorial badge missing');
  assert.ok(difficulty.guide?.trim(), level.id + ' guide missing');
  assert.equal(level.pieces.length, section.minimumAnimals, level.id + ' tutorial animal count');
  const length = shortest(level);
  assert.ok(length !== null, level.id + ' unsolvable tutorial');
  assert.equal(difficulty.par, length, level.id + ' wrong shortest length');
  assert.equal(difficulty.campaign.score, campaignScore(length, 0), level.id + ' wrong tutorial score');
  assert.equal(difficulty.reference.length, length, level.id + ' nonoptimal reference');
  const trace = replay(level, difficulty.reference);
  const used = new Set(trace.map(step => step.floor));
  assert.ok(trace[trace.length - 1].result.board.won, level.id + ' reference did not finish');
  if (section.tutorial === 'slide') {
    assert.equal(level.width, 4);
    assert.equal(level.height, 2);
    assert.equal(length, 1);
    assert.equal(difficulty.limit, 5);
    assert.equal(level.floors.length + level.obstacles.length + level.partnerships.length, 0);
    assert.equal(difficulty.skills?.length ?? 0, 0);
  } else if (['portal', 'mud', 'spring', 'turn'].includes(section.tutorial)) {
    assert.equal(level.floors.length, 1);
    assert.equal(level.floors[0].type, section.tutorial);
    assert.ok(used.has(level.floors[0]), level.id + ' did not trigger the lesson tile');
    assert.equal(level.obstacles.length + level.partnerships.length + (difficulty.skills?.length ?? 0), 0);
    shortest({ ...level, floors: [] }, length);
  } else if (section.tutorial === 'skills') {
    assert.deepEqual(trace.flatMap(step => step.result.skill ? [step.result.skill] : []).sort(), ['break', 'jump']);
    assert.equal(level.floors.length + level.partnerships.length, 0);
  } else if (section.tutorial === 'fork') {
    assert.equal(level.floors.length, 1);
    const fork = level.floors[0];
    assert.equal(fork.type, 'fork');
    assert.equal(level.partnerships.length + level.obstacles.length + (difficulty.skills?.length ?? 0), 0);
    assert.equal(new Set(trace.filter(step => step.floor === fork).map(step => step.result.from.direction)).size, 3);
    assert.equal(new Set(trace.filter(step => step.floor === fork).map(step => step.result.from.id)).size, 3);
    shortest({ ...level, floors: [] }, length);
  } else {
    assert.equal(level.partnerships.length, 1);
    assert.equal(level.partnerships[0].type, 'cage');
    assert.equal(level.floors.length + level.obstacles.length + (difficulty.skills?.length ?? 0), 0);
    assert.equal(trace.filter(step => step.result.opened).length, 1);
  }
  return { id: level.id, block: section.number, width: level.width, height: level.height,
    animals: level.pieces.length, shortest: length, limit: difficulty.limit, depth: 0, score: difficulty.campaign.score };
}

function variants(level, board) {
  return board.pieces.flatMap(piece => [piece.id, piece.id + '!'])
    .map(input => move(level, board, input)).filter(result => result.status === 'moved');
}

function bestAnimalRoute(level, animal) {
  const group = roadGroups(level, initialBoard(level)).find(item => item.board.pieces.some(piece => piece.id === animal));
  let best = Infinity;
  const seen = new Map();
  const queue = [{ board: group.board, moves: 0 }];
  for (let index = 0; index < queue.length; index++) {
    assert.ok(index < SEARCH_LIMIT, level.id + ' beneficiary search exceeded its resource limit');
    const { board, moves } = queue[index];
    if (moves >= best) continue;
    if (board.pieces.some(piece => piece.id === animal && piece.locked)) {
      best = moves;
      continue;
    }
    const key = JSON.stringify(board);
    if ((seen.get(key) ?? Infinity) <= moves) continue;
    seen.set(key, moves);
    for (const result of variants(group.level, board)) {
      queue.push({ board: result.board, moves: moves + Number(result.from.id === animal) });
    }
  }
  return best;
}

function verifySharedTerrain(level, floor, users) {
  const group = roadGroups(level, initialBoard(level)).find(item => item.level.floors.includes(floor));
  let deadOrders = 0;
  let recoveredOrders = 0;
  const seen = new Set();
  const queue = [group.board];
  const preferred = users[0];
  for (let index = 0; index < queue.length; index++) {
    assert.ok(index < SEARCH_LIMIT, level.id + ' shared terrain order is unproven');
    const board = queue[index], key = JSON.stringify(board);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const next of variants(group.level, board)) {
      if (effect(next) !== floor) {
        queue.push(next.board);
      } else if (next.from.id !== preferred) {
        const trial = solve(group.level, next.board, SEARCH_LIMIT);
        assert.notEqual(trial.status, 'unknown', level.id + ' alternative shared usage is unproven');
        if (trial.status === 'dead') deadOrders++;
        else recoveredOrders++;
      }
    }
  }
  const shortFloor = { ...level, floors: level.floors.map(item => item === floor ?
    { ...floor, uses: floor.uses - 1 } : item) };
  const tooFew = solve(shortFloor, undefined, SEARCH_LIMIT);
  assert.notEqual(tooFew.status, 'unknown', level.id + ' depleted terrain is unproven');
  return { id: floor.id, users, deadOrders, recoveredOrders, depletedDead: tooFew.status === 'dead' };
}

function verifyFork(level, fork, trace) {
  const routes = new Map(trace.filter(step => step.floor === fork).map(({ result }) =>
    [result.from.direction, result.to.x + ',' + result.to.y]));
  const group = roadGroups(level, initialBoard(level)).find(item => item.level.floors.includes(fork));
  let hasRealChoice = false;
  const seen = new Set();
  const pending = [group.board];
  while (pending.length && !hasRealChoice) {
    const board = pending.pop();
    const key = JSON.stringify([board.pieces, board.remaining, board.opened, board.obstacles]);
    if (seen.has(key)) continue;
    seen.add(key);
    assert.ok(seen.size < SEARCH_LIMIT, level.id + ' branch search exceeded its resource limit');
    const moves = variants(group.level, board);
    const alternatives = moves.filter(result => effect(result) === fork);
    pending.push(...moves.map(result => result.board));
    if (alternatives.length < 2) continue;
    const costs = new Set();
    for (const result of alternatives) {
      const solved = solve(group.level, result.board, SEARCH_LIMIT);
      assert.notEqual(solved.status, 'unknown', level.id + ' unchecked branch ' + fork.id);
      costs.add(solved.status === 'solved' ? solved.actions.length : Infinity);
    }
    if (costs.size > 1) hasRealChoice = true;
  }
  const headings = Object.keys(fork.exits);
  assert.ok(headings.every(heading => routes.has(heading)) && new Set(routes.values()).size === headings.length &&
    hasRealChoice, level.id + ' fake or unproven branch ' + fork.id);
}

function verifyMoves(level, length) {
  const groups = roadGroups(level, initialBoard(level));
  if (groups.length > 1) {
    let total = 0;
    for (const group of groups) {
      const component = shortest(group.level);
      assert.ok(component !== null, level.id + ' a road group is unsolved');
      verifyGroupMoves(group.level, component);
      total += component;
    }
    assert.equal(total, length, level.id + ' independent route lengths do not add up');
    return;
  }
  verifyGroupMoves(level, length);
}

function verifyGroupMoves(level, length) {
  const byId = new Map(level.pieces.map((piece, index) => [piece.id, index]));
  const visited = new Set();
  let found = false;
  function walk(board, decisions, movement) {
    const remaining = board.pieces.filter(piece => !piece.locked).length;
    if (board.steps + remaining > length) return;
    if (board.won) {
      assert.equal(board.steps, length);
      assert.ok(decisions.every(value => value >= 3) && movement.every(value => value >= 4),
        level.id + ' a shortest route has fewer than three decisions or four movements for an animal');
      found = true;
      return;
    }
    const key = JSON.stringify([board, decisions, movement]);
    if (visited.has(key)) return;
    visited.add(key);
    assert.ok(visited.size < SEARCH_LIMIT, level.id + ' minimum animal route length is unproven');
    for (const result of variants(level, board)) {
      const index = byId.get(result.from.id);
      const counts = decisions.slice();
      const moves = movement.slice();
      if (effect(result) || result.roadTurn || result.stoppedBy || result.skill || result.opened || result.plate === 'pressed') {
        counts[index] = Math.min(3, counts[index] + 1);
      }
      if (!equalPoint(result.from, result.to)) moves[index] = Math.min(4, moves[index] + 1);
      walk(result.board, counts, moves);
    }
  }
  const initial = level.pieces.map(() => 0);
  walk(initialBoard(level), initial, initial);
  assert.ok(found, level.id + ' missing shortest route');
}

function verifyCageApproaches(level, trace) {
  let skillSwitch = 0;
  for (const rule of level.partnerships.filter(item => item.type === 'cage')) {
    const opening = trace.find(({ result }) => result.opened === rule.opens);
    assert.ok(opening, level.id + ' unreachable cage switch');
    const { level: part, board } = roadGroups(level, initialBoard(level))
      .find(item => item.level.partnerships.includes(rule));
    const visited = new Set();
    const queue = [board];
    let ordinary = false;
    for (let index = 0; index < queue.length && !ordinary; index++) {
      const current = queue[index];
      const key = JSON.stringify([current.pieces, current.remaining, current.opened, current.obstacles]);
      if (visited.has(key)) continue;
      visited.add(key);
      assert.ok(visited.size < SEARCH_LIMIT, level.id + ' cage approach search limit');
      for (const result of variants(part, current)) {
        if (result.from.id === rule.piece && result.skill) continue;
        if (result.opened === rule.opens) {
          ordinary = true;
          break;
        }
        queue.push(result.board);
      }
    }
    if (!ordinary) skillSwitch++;
    else assert.ok(opening.floor && opening.result.effect?.redirected, level.id + ' cage uses a plain walking switch');
  }
  return skillSwitch;
}

function verifyBorrowing(level, trace, length) {
  const proof = new Map();
  const push = (from, to, time) => {
    if (from !== to) proof.set(from + '>' + to + ':' + time, { from, to, time });
  };
  const limit = Math.min(length, level.difficulty.limit);
  for (const [index, { result }] of trace.entries()) {
    if (!result.stoppedBy || result.blockedBy) continue;
    const trial = { ...level, difficulty: { ...level.difficulty, limit, preventedStop: {
      animal: result.from.id, by: result.stoppedBy, at: result.to,
    } } };
    if (shortest(trial) === null) push(result.stoppedBy, result.from.id, index);
  }
  for (const rule of level.partnerships) {
    shortest({ ...level, difficulty: { ...level.difficulty, limit }, partnerships: level.partnerships.map(item =>
      item === rule ? { ...rule, piece: 'disabled-signal' } : item) }, length);
    if (rule.type === 'cage') {
      const time = trace.findIndex(step => step.result.opened === rule.opens && isCaged(level, step.before, rule.opens));
      assert.ok(time >= 0 && trace.findIndex(step => step.result.from.id === rule.opens) > time,
        level.id + ' impossible cage order ' + rule.id);
      push(rule.piece, rule.opens, time);
    } else {
      const time = trace.findIndex(step =>
        step.floor?.id === rule.floor && step.result.from.id !== rule.piece && isPressed(step.before, rule));
      assert.ok(time >= 0, level.id + ' pressure plate never helps another animal ' + rule.id);
      push(rule.piece, trace[time].result.from.id, time);
    }
  }
  let crossSkill = false;
  const marshProof = [];
  for (const [index, { result }] of trace.entries()) {
    if (!result.skill) continue;
    const change = result.broken ?? result.from;
    const beneficiary = trace.slice(index + 1).find(step => {
      if (step.result.from.id === result.from.id) return false;
      const blocked = { ...step.before, obstacles: [...step.before.obstacles, change] };
      const ablated = move(level, blocked, step.input);
      return ablated.status !== 'moved' || !equalPoint(ablated.to, step.result.to) ||
        ablated.to.direction !== step.result.to.direction;
    });
    if (!beneficiary) continue;
    const trial = { ...level, difficulty: { ...level.difficulty, limit,
      preventedSkill: { animal: result.from.id, at: result.from } } };
    if (shortest(trial) !== null) continue;
    crossSkill = true;
    push(result.from.id, beneficiary.result.from.id, trace.indexOf(beneficiary));
  }
  for (const swamp of level.floors.filter(item => item.type === 'mud')) {
    const stop = trace.findIndex(step => step.result.blockedBy === swamp);
    assert.ok(stop >= 0, level.id + ' swamp never creates a helpful stop ' + swamp.id);
    const source = trace[stop].result.from.id;
    const helpful = trace.slice(stop + 1).find(step => step.result.stoppedBy === source &&
      equalPoint(trace[stop].result.to, step.before.pieces.find(piece => piece.id === source)));
    assert.ok(helpful, level.id + ' swamp helps no other animal ' + swamp.id);
    const ablated = { ...level, floors: level.floors.map(floor =>
      floor === swamp ? { ...swamp, ignoredBy: source } : floor) };
    shortest({ ...ablated, difficulty: { ...level.difficulty, limit } }, length);
    const beneficiary = helpful.result.from.id;
    const normal = bestAnimalRoute(level, beneficiary);
    const withoutStop = bestAnimalRoute(ablated, beneficiary);
    assert.ok(Number.isFinite(normal) && withoutStop > normal, level.id + ' swamp does not improve the other animal’s route');
    marshProof.push({ id: swamp.id, source, beneficiary, normal,
      withoutStop: Number.isFinite(withoutStop) ? withoutStop : null });
    push(source, helpful.result.from.id, trace.indexOf(helpful));
  }
  const chain = new Map();
  for (const { from, to } of Array.from(proof.values()).sort((a, b) => a.time - b.time)) {
    chain.set(to, Math.max(chain.get(to) ?? 0, (chain.get(from) ?? 0) + 1));
  }
  return { depth: Math.max(0, ...chain.values()), crossSkill, marshProof };
}

function verifyChallenge(level, section, { draftScore = false } = {}) {
  const { difficulty } = level;
  const openingRelay = level.id === 'window-06';
  assert.equal(level.width, openingRelay ? 5 : section.boardSize, level.id + ' wrong width');
  assert.equal(level.height, openingRelay ? 6 : section.boardSize, level.id + ' wrong height');
  assert.ok(openingRelay ? level.pieces.length === 3 : level.pieces.length >= section.minimumAnimals,
    level.id + ' wrong animal count');
  assert.ok(!difficulty.isTutorial, level.id + ' unexpected tutorial');
  if (section.number <= 8) {
    const allowed = { 2: [], 4: ['portal'], 6: ['mud', 'portal'], 8: ['spring', 'portal', 'mud'] }[section.number];
    assert.ok(level.floors.every(floor => allowed.includes(floor.type)) && !difficulty.skills?.length &&
      !level.partnerships.length && !level.walls.length && !level.obstacles.length,
    level.id + ' includes a locked mechanic or an unexplained blocker');
  }
  const needsPractice = Number(level.id.slice(-2)) === section.from && section.number !== 17;
  assert.equal(Boolean(level.practice), needsPractice, level.id + ' integration practice slot');
  if (level.practice) {
    const prior = CAMPAIGN.find(item => item.number === section.number - 1);
    const { floors, difficulty: practice } = level.practice;
    const types = new Set(floors.map(floor => floor.type));
    for (const skill of practice.skills ?? []) types.add(skill);
    for (const rule of level.practice.partnerships) types.add(rule.type);
    const taught = CAMPAIGN.filter(item => item.to < section.from && item.tutorial)
      .flatMap(item => item.tutorial === 'skills' ? ['jump', 'break'] : [item.tutorial]);
    assert.ok([...types].every(kind => taught.includes(kind)), level.id + ' practice uses an unlearned mechanic');
    if (prior.tutorial === 'slide') assert.equal(types.size, 0, level.id + ' first integration must use only sliding');
    else {
      const introduced = prior.tutorial === 'skills' ? ['jump', 'break'] : [prior.tutorial];
      assert.ok(introduced.every(kind => types.has(kind)) && types.size <= introduced.length + 1,
        level.id + ' practice must focus on the new and at most one already learned mechanic');
    }
    const practiceShortest = shortest(level.practice);
    assert.ok(practiceShortest !== null && practiceShortest === practice.reference?.length,
      level.id + ' practice has no shortest reference');
    const practiceProof = replay(level.practice, practice.reference);
    assert.ok(practiceProof[practiceProof.length - 1].result.board.won, level.id + ' practice replay did not finish');
    for (const floor of floors) {
      assert.ok(practiceProof.some(step => step.floor === floor), level.id + ' practice contains unused terrain');
      shortest({ ...level.practice, floors: floors.filter(item => item !== floor) }, practiceShortest);
    }
  }
  const length = shortest(level);
  assert.ok(length !== null && difficulty.reference?.length === length && length === difficulty.par,
    level.id + ' shortest reference is required');
  const trace = replay(level, difficulty.reference);
  assert.ok(trace[trace.length - 1].result.board.won);
  assert.ok([3, 6].includes(difficulty.limit - length), level.id + ' wrong budget allowance');
  const limit = length;
  const counts = { cage: level.partnerships.filter(rule => rule.type === 'cage').length };
  const shared = [];
  for (const floor of level.floors) {
    assert.ok(floor.id && floor.uses && trace.some(step => step.floor === floor), level.id + ' unused terrain');
    shortest({ ...level, difficulty: { ...difficulty, limit }, floors: level.floors.filter(item => item !== floor) }, length);
    counts[floor.type] = (counts[floor.type] ?? 0) + 1;
    if (floor.type === 'fork') verifyFork(level, floor, trace);
    const users = [...new Set(trace.filter(step => step.floor === floor).map(step => step.result.from.id))];
    if (users.length > 1) shared.push(verifySharedTerrain(level, floor, users));
    for (const { before, result, floor: used } of trace) {
      assert.equal(result.board.remaining[floor.id], before.remaining[floor.id] - Number(used === floor),
        level.id + ' inconsistent terrain consumption');
    }
  }
  if (section.number === 10) {
    const angles = level.floors.filter(floor => floor.type === 'turn').map(floor => floor.degrees);
    assert.ok(new Set(angles).size >= 2 &&
      angles.every(angle => angles.filter(value => value === angle).length <= 2),
    level.id + ' repeated or insufficient turn angles');
  }
  if (section.number === 16) counts.skillSwitch = verifyCageApproaches(level, trace);
  const skillCounts = trace.reduce((all, step) => {
    if (step.result.skill) all[step.result.skill]++;
    return all;
  }, { jump: 0, break: 0 });
  counts.jumpUses = skillCounts.jump;
  counts.breakUses = skillCounts.break;
  counts.skillUses = counts.jumpUses + counts.breakUses;
  for (const [kind, count] of Object.entries({ ...skillCounts, allSkills: counts.skillUses })) {
    if (!count) continue;
    let required = 0;
    for (const { level: part } of roadGroups(level, initialBoard(level))) {
      const partLength = shortest(part);
      const partIds = new Set(part.pieces.map(piece => piece.id));
      const used = trace.filter(({ result }) => partIds.has(result.from.id) &&
        result.skill && (kind === 'allSkills' || result.skill === kind)).length;
      for (let uses = 0; uses <= used; uses++) {
        const capped = { ...part, difficulty: { ...part.difficulty, limit: partLength, actionLimits: { [kind]: uses } } };
        if (shortest(capped) !== null) { required += uses; break; }
      }
    }
    assert.equal(required, count, level.id + ' has optional ' + kind + ' actions on a shortest path');
  }
  for (const [kind, minimum] of Object.entries(section.minimum ?? {})) {
    assert.ok((counts[kind] ?? 0) >= minimum, level.id + ' below quota for ' + kind);
  }
  const { depth: dependency, crossSkill, marshProof } = verifyBorrowing(level, trace, length);
  if (openingRelay) assert.ok(dependency >= 2 && length <= 18, level.id + ' opening relay is too long or missing a dependency');
  const depth = Math.max(dependency, ...shared.filter(proof => proof.deadOrders > 0).map(proof => proof.users.length - 1));
  if (section.number >= 12) assert.ok(crossSkill && depth > 0, level.id + ' no essential cross-animal skill');
  if (!draftScore) assert.equal(difficulty.campaign.score, campaignScore(length, depth), level.id + ' wrong difficulty score');
  verifyMoves(level, length);
  return { id: level.id, block: section.number, width: level.width, height: level.height, animals: level.pieces.length,
    shortest: length, score: campaignScore(length, depth), depth, limit: difficulty.limit, counts, marshProof, shared,
    springDirections: level.floors.filter(floor => floor.type === 'spring').map(floor => floor.direction),
    nearPortals: level.floors.filter(floor => floor.type === 'portal' && floor.variant === 'near').length };
}

function verifyOnboarding(level, number) {
  const expected = [2, 3, 4, 6][number - 2];
  const { difficulty } = level;
  assert.ok(difficulty.isTutorial && difficulty.guide && level.roads);
  assert.equal(level.pieces.length, number === 5 ? 2 : 1);
  assert.equal(level.floors.length + level.partnerships.length + level.obstacles.length, 0);
  assert.equal(shortest(level), expected);
  assert.equal(difficulty.par, expected);
  const trace = replay(level, difficulty.reference);
  assert.equal(trace.length, expected);
  assert.ok(trace.at(-1).result.board.won);
  const depth = number === 5 ? 1 : 0;
  if (depth) {
    const borrow = trace.find(step => step.result.stoppedBy);
    assert.ok(borrow, 'The fifth board must teach a real borrowed stop');
    shortest({ ...level, difficulty: { ...difficulty, limit: expected, preventedStop: {
      animal: borrow.result.from.id, by: borrow.result.stoppedBy, at: borrow.result.to,
    } } }, expected);
  }
  assert.equal(difficulty.campaign.score, campaignScore(expected, depth));
  return { id: level.id, block: 2, width: level.width, height: level.height, animals: level.pieces.length,
    shortest: expected, limit: difficulty.limit, depth, score: difficulty.campaign.score };
}

function verifyCampaignSlice(levels, options = {}) {
  const rows = levels.map(level => {
    const number = Number(level.id.slice(-2));
    const section = CAMPAIGN.find(item => number >= item.from && number <= item.to);
    assert.ok(section && level.difficulty.campaign?.block === section.number, level.id + ' wrong campaign block');
    if (number >= 2 && number <= 5) return verifyOnboarding(level, number);
    return section.tutorial ? verifyLesson(level, section) : verifyChallenge(level, section, options);
  });
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    if (previous?.block === row.block) assert.ok(row.shortest >= previous.shortest && row.score >= previous.score,
      row.id + ' descending difficulty within block');
  });
  const portalBlock = rows.filter(row => row.block === 4);
  if (portalBlock.length === 5) {
    assert.ok(portalBlock.some(row => row.nearPortals > 0) && portalBlock.some(row => row.counts.portal > row.nearPortals),
      'Portal block must use both near and far exits');
    assert.ok(portalBlock.some(row => row.shared.some(proof => proof.deadOrders > 0 && proof.depletedDead)),
      'Portal block has no certified wrong-order or depletion case');
  }
  const springBlock = rows.filter(row => row.block === 8);
  if (springBlock.length === 10) {
    assert.ok(['>', '<', '^', 'v'].every(direction => springBlock.some(row => row.springDirections.includes(direction))),
      'Spring block must cover the four axis directions');
  }
  const cageBlock = rows.filter(row => row.block === 16);
  if (cageBlock.length >= 3) assert.ok(cageBlock.filter(row => row.counts.skillSwitch > 0).length >= 3,
    'Cage block needs three or more skill-gated levels');
  return rows;
}

function verifyOpeningAndDrafts() {
  const drafts = parseLevelPack(require('./campaign-lessons.json'));
  const levels = [FIRST_LEVELS[0], ...drafts];
  return levels.map(level => verifyLesson(level, CAMPAIGN.find(section => section.number === level.difficulty.campaign.block)));
}

function verifyPublished(through) {
  const all = [...FIRST_LEVELS, ...parseLevelPack(require('../../assets/levels-extra/ordinary.json'))];
  assert.ok(Number.isInteger(through) && through >= 1 && through <= CAMPAIGN[CAMPAIGN.length - 1].to);
  const requested = Array.from({ length: through }, (_, index) => {
    const number = index + 1;
    const level = all[index];
    const section = CAMPAIGN.find(section => number >= section.from && number <= section.to);
    const id = 'window-' + String(number).padStart(2, '0');
    assert.ok(level?.id === id && level.difficulty.campaign?.block === section.number,
      'New campaign is not ready for publication at level ' + number);
    return level;
  });
  const rows = verifyCampaignSlice(requested);
  if (through >= 40) {
    const angles = rows.filter(row => row.block === 10).flatMap(row =>
      all[Number(row.id.slice(-2)) - 1].floors.filter(floor => floor.type === 'turn').map(floor => floor.degrees));
    assert.equal(new Set(angles).size, 7, 'Rotator block does not cover all seven angles');
  }
  return rows;
}

module.exports = { verifyOpeningAndDrafts, verifyPublished, verifyCampaignSlice };
if (require.main === module) {
  const through = process.argv.find(arg => arg.startsWith('--through='));
  const result = process.argv.includes('--drafts') ? verifyOpeningAndDrafts() :
    verifyPublished(through ? Number(through.split('=')[1]) : require('../../.dev/core/core/level-pack.js').LEVEL_COUNT);
  console.log(JSON.stringify(result, null, 2));
}
