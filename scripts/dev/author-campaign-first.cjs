const fs = require('node:fs');
const path = require('node:path');
const { parseLevelPack } = require('../../.dev/core/core/level-pack.js');
const { solve } = require('../../.dev/core/core/board.js');
const { campaignScore } = require('../../.dev/core/core/campaign.js');
const { verifyCampaignSlice } = require('./verify-campaign.cjs');

const size = { basic: 9, portal: 10, mud: 11, spring: 12 };
const kinds = 'abcd';
const p = (x, y) => ({ x, y });
const point = ([x, y]) => p(x, y);
const heading = ([x, y], [u, v]) => u > x ? '>' : u < x ? '<' : v > y ? 'v' : '^';
const animal = (kind, path, home = path[path.length - 1]) => ({ kind, path, home });
const solo = (long, kind) => ({
  width: 3, height: 3,
  animals: [animal(kind, [[0, 0], [2, 0], [2, 1], [0, 1], [0, 2], ...(long ? [[2, 2]] : [])])],
  extra: [], floors: [],
});

function borrowing(mud, a, b) {
  // The first animal holds an interior stop for the second animal's home.
  const blocker = [[4, 0], [2, 0], [2, 1], [3, 1], ...(mud ? [[3, 3], [4, 3]] : [[3, 2], [4, 2]])];
  const friend = [[1, 0], [0, 0], [0, 1], [1, 1], [1, 2], [4, 2]];
  return {
    width: 5, height: mud ? 4 : 3,
    animals: [animal(a, blocker), animal(b, friend, [2, 2])], extra: [],
    floors: mud ? [{ type: 'mud', at: [3, 3], intent: '先留住横道上的动物，让伙伴停在小屋' }] : [],
  };
}

function linkedWetland(triple, a, b) {
  const module = borrowing(true, a, b);
  const blocker = module.animals[0];
  if (triple) {
    module.width = 6;
    blocker.path[blocker.path.length - 1] = [5, 3];
    blocker.home = [5, 0];
    module.extra.push([[5, 1], [4, 1]]);
    module.floors.push({ type: 'spring', at: [5, 3], launch: [5, 1], distance: 2,
      intent: '帮助伙伴后转到下侧，两格助跑才能弹到圆环前' });
    module.floors.push({ type: 'portal', at: [4, 1], to: [5, 0], variant: 'near',
      intent: '承接弹簧落点，把留下帮忙的动物送回右上小屋' });
  } else {
    blocker.home = [4, 1];
    module.floors.push({ type: 'portal', at: [4, 3], to: [4, 1], variant: 'near',
      intent: '给伙伴留好停点后，借近环回到离开湿地的上方小屋' });
  }
  return module;
}

function relay(a, b, c) {
  const module = borrowing(false, a, b);
  module.height = 6;
  module.animals.push(animal(c, [[0, 3], [1, 3], [1, 4], [0, 4], [0, 5], [2, 5], [2, 2]], [2, 3]));
  return module;
}

function portal(far, kind) {
  const entrance = far ? [0, 0] : [1, 1];
  return {
    width: 3, height: 3,
    animals: [animal(kind, far ? [[1, 0], [2, 0], [2, 1], [0, 1], [0, 0]] :
      [[0, 0], [2, 0], [2, 1], [0, 1]], [0, 2])],
    extra: [[[2, 2], [0, 2]]],
    floors: [{ type: 'portal', at: entrance, to: [2, 2], ...(!far ? { variant: 'near' } : {}),
      intent: far ? '跨过两行回到下侧屋道' : '在相邻小路间短传，避开走过头' }],
  };
}

function sharedPortal(a, b) {
  return {
    width: 6, height: 3,
    animals: [
      animal(a, [[2, 0], [0, 0], [0, 1], [3, 1]], [5, 2]),
      animal(b, [[5, 0], [5, 1], [4, 1], [4, 0], [3, 0], [3, 1]], [4, 2]),
    ],
    extra: [[[4, 2], [5, 2]]],
    floors: [{ type: 'portal', at: [3, 1], to: [4, 2], uses: 2, variant: 'near',
      intent: '两只动物共享圆环，先让通过出口的动物到前方小屋' }],
  };
}

function spring(long, kind) {
  return {
    width: 4, height: long ? 4 : 3,
    animals: [animal(kind, [[1, 2], [0, 2], [0, 0], [2, 0]], long ? [3, 3] : [3, 2])],
    extra: [[[2, 2], [3, 2], ...(long ? [[3, 3]] : [])]],
    floors: [{ type: 'spring', at: [2, 0], launch: [2, 2], distance: 2,
      intent: '先绕到两格助跑线，弹过草地进入另一条小径' }],
  };
}

function springPortal(long, kind) {
  const result = spring(long, kind);
  result.height = 4;
  result.animals[0].home = [2, 3];
  result.floors.push({ type: 'portal', at: long ? [3, 3] : [3, 2], to: [2, 3], variant: 'near',
    intent: '弹到下层后，再走过近环进入草地背面的小屋' });
  return result;
}

function place(board, capsule, left, top, orientation = 0, flip = false) {
  const map = ([x, y]) => {
    const u = flip ? capsule.width - 1 - x : x;
    const maxX = capsule.width - 1, maxY = capsule.height - 1;
    const transformed = [[u, y], [maxY - y, u], [maxX - u, maxY - y], [y, maxX - u]][orientation];
    return [left + transformed[0], top + transformed[1]];
  };
  const put = ([x, y], token) => {
    if (board.cells[y]?.[x] !== '.') throw new Error(board.id + ' overlaps at ' + x + ',' + y);
    board.cells[y][x] = token;
  };
  const addRoad = route => board.roads.push(route.map(map).map(p => p.join(',')).join(' '));
  for (const item of capsule.animals) {
    const [from, next] = item.path.map(map);
    put(from, item.kind + heading(from, next));
    put(map(item.home), item.kind);
    addRoad(item.path);
  }
  for (const road of capsule.extra) addRoad(road);
  for (const { at, to, launch, ...floor } of capsule.floors) {
    board.floors.push({ ...floor, id: floor.type + '-' + (board.floors.length + 1),
      ...point(map(at)), uses: floor.uses ?? 1,
      ...(to ? { to: point(map(to)) } : {}),
      ...(launch ? { direction: heading(map(at), map(launch)) } : {}),
    });
  }
}

function makeBoard(number, theme, group, block, hint, practice) {
  const side = size[group];
  return {
    id: 'window-' + String(number).padStart(2, '0'), version: 14,
    cells: Array.from({ length: side }, () => Array(side).fill('.')),
    floors: [], roads: [], obstacleDesign: [], partnerships: [],
    difficulty: { isTutorial: false, guide: hint, hint, campaign: { block, score: 8, theme } },
    ...(practice ? { practice } : {}),
  };
}

function author(board, slack = 3) {
  const { cells, ...raw } = board;
  raw.rows = cells.map(row => row.join(' '));
  const [level] = parseLevelPack([raw]);
  const result = solve(level, undefined, 300000);
  if (result.status !== 'solved') throw new Error(raw.id + ' draft search ' + result.status);
  raw.difficulty.par = result.actions.length;
  raw.difficulty.limit = result.actions.length + slack;
  raw.difficulty.reference = result.actions;
  const [proved] = parseLevelPack([raw]);
  raw.difficulty.campaign.score = campaignScore(result.actions.length, verifyCampaignSlice([proved], { draftScore: true })[0].depth);
  return raw;
}

const practice = (rows, guide, ref, floors = []) => ({
  rows, difficulty: { isTutorial: true, guide, hint: guide, reference: ref, par: ref.length, limit: ref.length + 3 }, floors,
});

const practiceBoards = {
  2: practice(['c . . c<', '. . . .'], '换个朝向，点小猫向左回家', ['p0']),
  8: practice(['a> . . . . .', '. . . . . .', '. . . . . a'],
    '先出圆环，再沿原来的箭头走到屋前', ['p0', 'p0'],
    [{ type: 'portal', id: 'ring', x: 2, y: 0, to: p(4, 2), uses: 1, intent: '传送后接一次普通滑行' }]),
  14: practice(['a> . . . . .', '. . . . a .', '. . . . . .'],
    '先传送，再借沼泽停在小屋', ['p0', 'p0'],
    [{ type: 'portal', id: 'ring', x: 1, y: 0, to: p(2, 1), variant: 'near', uses: 1, intent: '从近环进入沟前小径' },
     { type: 'mud', id: 'stop', x: 5, y: 1, uses: 1, intent: '让小兔不滑过小屋' }]),
  20: practice(['c> . . . . . .', '. . . . . . c', '. . . . . . .'],
    '走足两格向下弹，再走进圆环', ['p0', 'p0'],
    [{ type: 'spring', id: 'coil', x: 2, y: 0, direction: 'v', distance: 2, uses: 1, intent: '弹进下行助跑线' },
     { type: 'portal', id: 'ring', x: 3, y: 2, to: p(6, 1), uses: 1, intent: '跨行送到终点' }]),
};

const levels = [];
const k = (x) => kinds[x % kinds.length];
const introductory = [
  { rows: ['a> . .', '. . .', '. . a'], roads: ['0,0 2,0 2,2'], guide: '滑到弯角会停下，再点小兔继续。', ref: ['p0','p0'] },
  { rows: ['c> . .', 'c . .'], roads: ['0,0 2,0 2,1 0,1'], guide: '每到一个弯角，看看箭头，再点小猫。', ref: ['p0','p0','p0'] },
  { rows: ['d> . .', '. . .', 'd . .'], roads: ['0,0 2,0 2,1 0,1 0,2'], guide: '沿着小路走，停在弯角就再点一下。', ref: ['p0','p0','p0','p0'] },
  { rows: ['a> . . . b<', '. . . . .', '. . a . b'], roads: ['0,0 1,0 1,2 4,2','4,0 3,0 3,2 4,2'],
    guide: '先让右边的小熊走两步停在路口，再送小兔回家。', ref: ['p1','p1','p0','p0','p0','p1'] },
];
for (const [index, item] of introductory.entries()) {
  const par = item.ref.length;
  levels.push({ id: 'window-0'+(index+2), version: 15, rows: item.rows, roads: item.roads, floors: [],
    difficulty: { isTutorial: true, guide: item.guide, hint: item.guide, par, limit: par+6,
      reference: item.ref, campaign: { block: 2, score: campaignScore(par, index === 3 ? 1 : 0), theme: ['第一道弯','折返小路','四段归途','借个停点'][index] } } });
}
for (let index = 4; index < 5; index++) {
  const number = index + 2;
  const b = makeBoard(number, ['石桥等一等', '清晨的岔口', '并肩过桥', '两条回家路', '暮色借位'][index],
    'basic', 2, index >= 3 ? '先借位送一只到家，再借它接住第三只' :
      '看弯道上的箭头，先让伙伴停在交会点', practiceBoards[number]);
  if (index >= 3) {
    place(b, relay(k(index), k(index + 1), k(index + 2)), 0, 0, index % 2 ? 2 : 0);
    [[6, 0], [6, 3], [6, 6]].forEach(([x, y], i) =>
      place(b, solo(i < index - 2, k(index + i + 2)), x, y, (i + index) % 4, true));
  } else {
    place(b, borrowing(false, k(index), k(index + 1)), 0, 0, index % 2 ? 2 : 0);
    [[6, 0], [0, 3], [3, 3], [6, 3]].forEach(([x, y], i) =>
      place(b, solo(i < index, k(index + i + 2)), x, y, (i + index) % 4, index > 1));
  }
  levels.push(author(b));
}

for (let index = 0; index < 5; index++) {
  const number = index + 8;
  const b = makeBoard(number, ['三枚圆环', '近环回家', '换一条岸', '轮流过环', '出口留给伙伴'][index],
    'portal', 4, index >= 3 ? '共享圆环先给要走远的伙伴，别先占住出口' : '先找圆环的落点，再走下半段',
    practiceBoards[number]);
  if (index >= 3) place(b, sharedPortal(k(index), k(index + 1)), 0, 0, index === 4 ? 2 : 0);
  const slots = [[0, 0], [3, 0], [6, 0], [0, 3], [3, 3], [6, 3], [0, 6], [3, 6], [6, 6]];
  const selected = index >= 3 ? slots.slice(2) : slots.slice(0, 8);
  selected.forEach(([x, y], i) => {
    const teleports = index >= 3 ? 2 : 3;
    const item = i < teleports ? portal(i < index + 1, k(index + i + 2)) : solo(i - teleports < index, k(index + i + 2));
    place(b, item, x, y, (index + i) % 4, Boolean(index % 2));
  });
  levels.push(author(b));
}

for (let index = 0; index < 5; index++) {
  const number = index + 14;
  const b = makeBoard(number, ['沟边等伙伴', '停一下就到家', '三条湿地小道', '折回看沟', '湿地里的近环'][index],
    'mud', 6, '先让伙伴停在沼泽前，再让动物借它停在小屋', practiceBoards[number]);
  [[0, 0], [6, 0], [0, 4]].forEach(([x, y], i) =>
    place(b, index >= 3 && i === 2 ? linkedWetland(false, k(index + i), k(index + i + 1)) :
      borrowing(true, k(index + i), k(index + i + 1)), x, y, (index + i) % 2 ? 2 : 0, Boolean(index % 2)));
  place(b, index >= 3 ? solo(true, k(index + 3)) : portal(index >= 1, k(index + 3)), 6, 4, index % 4);
  place(b, solo(index >= 2, k(index + 4)), 0, 8, (index + 1) % 4);
  place(b, solo(index >= 3, k(index + 5)), 4, 8, (index + 2) % 4);
  levels.push(author(b, index === 4 ? 6 : 3));
}

for (let index = 0; index < 10; index++) {
  const number = index + 20;
  const b = makeBoard(number, [
    '弹过林间', '向左起跳', '两道圆环', '绕开草坪', '先找助跑线',
    '沿着湿地走', '弹回下坡', '向上越过草地', '三路交会', '最后一段助跑',
  ][index], 'spring', 8, '观察弹簧落点，沼泽前先给伙伴留停点', practiceBoards[number]);
  const triple = index >= 7;
  const duo = index >= 5 && !triple;
  [[0, 0], [6, 0]].forEach(([x, y], i) =>
    place(b, triple && i === 0 ? linkedWetland(true, k(index + i), k(index + i + 1)) :
      borrowing(true, k(index + i), k(index + i + 1)), x, y, (index + i) % 2 ? 2 : 0, Boolean(index % 2)));
  for (let i = 0; i < 3; i++) {
    const long = i < Math.floor(index / 2);
    const module = i !== 0 ? spring(long, k(index + i + 2)) : triple ? solo(long, k(index + 2)) :
      duo ? springPortal(long, k(index + 2)) : spring(long, k(index + 2));
    place(b, module, i * 4, 4, (index + i) % 4, Boolean(index % 2));
  }
  place(b, duo || triple ? solo(index >= 3, k(index + 1)) : portal(index >= 3, k(index + 1)), 0, 8, index % 4);
  place(b, portal(index >= 6, k(index + 3)), 4, 8, (index + 1) % 4);
  place(b, solo(index >= 8, k(index + 2)), 8, 8, (index + 2) % 4);
  levels.push(author(b, index === 6 ? 6 : 3));
}

levels.push(...require('./campaign-lessons.json'));
levels.sort((a, b) => a.id.localeCompare(b.id));
const project = path.resolve(__dirname, '../..');
if (require.main === module) {
  const compiled = require('../../.dev/core/core/levels.js');
  verifyCampaignSlice([compiled.FIRST_LEVELS[0], ...parseLevelPack(levels)]);
  const name = path.join(project, '.dev', 'campaign-first-candidate.json');
  fs.writeFileSync(name, JSON.stringify(levels, null, 2) + '\n');
  console.log('Candidate written after checking all 29 levels:', name);
  if (process.argv.includes('--install')) {
    const startup = require('../../.dev/core/core/opening-sample.js').OPENING_LEVELS[0];
    const dataFile = path.join(project, 'assets', 'levels-extra', 'ordinary.json');
    const previous = fs.readFileSync(dataFile, 'utf8');
    const marker = previous.indexOf('    "id": "window-30"');
    if (marker < 0) throw new Error('Legacy boundary missing');
    const legacy = previous.slice(previous.lastIndexOf('  {', marker));
    const slots = levels.slice(2);
    if (slots.length !== 26 || slots[0].id !== 'window-04' || slots.at(-1).id !== 'window-29') {
      throw new Error('Invalid campaign publication range');
    }
    fs.writeFileSync(path.join(project, 'assets', 'scripts', 'core', 'opening-sample.ts'),
      '// The first three boards are available before the extra-level bundle loads.\n' +
      'export const OPENING_LEVELS = ' + JSON.stringify([startup, ...levels.slice(0, 2)], null, 2) + ' as const;\n');
    fs.writeFileSync(dataFile, '[' + JSON.stringify(slots, null, 2).slice(1, -2) + ',\n' + legacy);
    console.log('Installed levels 1–29; levels 30–70 retained as-is.');
  }
}
module.exports = { levels };
