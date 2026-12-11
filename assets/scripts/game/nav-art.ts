import { Graphics } from 'cc';
import type { Node } from 'cc';
import { oval, polygon } from './forest-art';
import { GAME_TITLE } from './title';
import { THEME } from './theme';
import { box, color, label, nodeAt, printedTitle } from './ui-kit';
import type { Skill } from '../core/board';

const { wordmark, nav } = THEME;

export function makeWordmark(root: Node, x: number, y: number, width: number, height: number, font: number): Node {
  const group = nodeAt(root, 'Game wordmark', x, y, width, height);
  const front = printedTitle(label(group, 'Wordmark animals', GAME_TITLE.name.slice(0, -2),
    -width * 0.16, 0, width * 0.62, height, font, wordmark.leading));
  const home = printedTitle(label(group, 'Wordmark home', GAME_TITLE.name.slice(-2),
    width * 0.27, 2, width * 0.35, height, font * 1.04, wordmark.accent));
  front.node.angle = wordmark.tilts[0];
  home.node.angle = wordmark.tilts[1];
  const leaf = nodeAt(group, 'Wordmark leaf', width * 0.43, height * 0.31, 30, 20).addComponent(Graphics);
  oval(leaf, 0, 0, 10, 4, wordmark.leaf);
  oval(leaf, -3, 1, 5, 2, wordmark.leafLight);
  leaf.node.angle = 33;
  return group;
}

export function drawHomeIcon(g: Graphics): void {
  oval(g, 0, -1, 24, 23, nav.wall, 234);
  box(g, -12, -13, 24, 22, 5, nav.wall);
  polygon(g, [[-17, 4], [0, 17], [17, 4], [14, 0], [-14, 0]], nav.outline);
  polygon(g, [[-14, 5], [0, 15], [14, 5], [12, 2], [-12, 2]], nav.roof);
  box(g, -3.5, -13, 7, 10, 2, nav.outline);
  box(g, 5, -7, 4.5, 5, 1, nav.glass);
}

export function drawHintIcon(g: Graphics, enabled: boolean): void {
  oval(g, 0, 2, 19, 18, enabled ? nav.glow : nav.glowOff, enabled ? 166 : 125);
  oval(g, 0, 5, 10, 11, enabled ? nav.glass : nav.glassOff);
  oval(g, -3, 8, 3, 3, nav.wall, enabled ? 230 : 105);
  box(g, -5, -9, 10, 7, 2, nav.base);
  g.strokeColor = color(enabled ? nav.base : nav.glassOff);
  g.lineWidth = 1.8;
  g.moveTo(-3, -12);
  g.lineTo(3, -12);
  g.stroke();
}

export function drawSkillIcon(g: Graphics, skill: Skill, enabled: boolean): void {
  const ink = enabled ? nav.outline : nav.base;
  oval(g, 0, 0, 20, 20, enabled ? nav.glow : nav.glowOff);
  if (skill === 'jump') {
    oval(g, -6, 8, 3.5, 9, ink);
    oval(g, 6, 8, 3.5, 9, ink);
    oval(g, 0, -6, 11, 8, ink);
    oval(g, -4, -5, 1.5, 1.6, nav.wall);
    oval(g, 4, -5, 1.5, 1.6, nav.wall);
  } else {
    box(g, -2.5, -14, 5, 19, 2, ink);
    box(g, -12, 1, 24, 12, 4, ink);
    box(g, -7, 6, 14, 2, 1, nav.wall);
  }
}
