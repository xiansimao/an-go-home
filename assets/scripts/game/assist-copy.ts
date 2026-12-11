import type { Direction, Kind, Skill } from '../core/board';
import type { Floor } from '../core/floors';

export const ASSIST_COPY = {
  hintTitle: '下一步提示',
  fallback: '先看看谁能给伙伴留下停点。',
  searching: '正在查看现在的棋盘…',
  limited: '可以按上面的思路继续观察棋盘。',
  stuckTitle: '小动物歇一歇',
  stuck: ['差一点点就到家啦，再试一次吧。', '换个顺序，小路也许就通啦。', '先歇一下，小屋的灯还亮着。'],
} as const;

export const ANIMAL_NAMES: Record<Kind, string> = { a: '小兔', b: '小熊', c: '小猫', d: '小松鼠' };
export const DIRECTION_NAMES: Record<Direction, string> = {
  '>': '右', '<': '左', '^': '上', v: '下', '↗': '右上', '↘': '右下', '↙': '左下', '↖': '左上',
};

export const SKILL_INFO: Readonly<Record<Skill, { title: string; effect: string; controls: string; unavailable: string }>> = {
  jump: { title: '兔子的跳跃', effect: '沿箭头跳两格，可越过一格木箱或泥沟。落点须安全，每次用 1 步。',
    controls: '按住小兔约半秒，看到落点后松手。', unavailable: '当前没有可执行跳跃的小兔。' },
  break: { title: '小熊的破箱', effect: '打碎正前方一格的木箱，熊留在原地。树桩不会碎，每次用 1 步。',
    controls: '按住小熊约半秒，看到裂纹后松手。', unavailable: '当前没有可执行破箱的小熊。' },
};

export const TERRAIN_INFO: Readonly<Record<Floor['type'], string>> = {
  portal: '传送　同编号跨行，出环时停下。',
  spring: '弹簧　滑或跳至少两格，再沿格面箭头弹射。',
  mud: '泥沟　滑到沟前，只有小兔可跳过去。',
  turn: '转纹　顺时针转指定角度，下次按新箭头。',
  fork: '分岔　依进入方向走不同路线，点地格查看出口。',
};
