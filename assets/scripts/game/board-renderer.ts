import { Graphics, Tween, UIOpacity, Vec3 } from 'cc';
import type { Level, Point } from '../core/board';
import { oval } from './forest-art';
import { THEME } from './theme';
import { box, color } from './ui-kit';
const { color: palette, radius, terrain } = THEME;
type Center = (x: number, y: number) => Vec3;

export function drawRoads(level: Level, gridArt: Graphics, cell: number, center: Center): void {
  if (!level.roads) return;
  const style = THEME.roads;
  gridArt.strokeColor = color(style.stroke);
  gridArt.lineWidth = cell * style.width;
  for (const road of level.roads.paths) {
    for (const [index, step] of road.entries()) {
      const point = center(step.x, step.y);
      if (index === 0) gridArt.moveTo(point.x, point.y);
      else gridArt.lineTo(point.x, point.y);
    }
    gridArt.stroke();
  }
  for (const road of level.roads.paths) {
    for (const step of road.slice(1, -1)) {
      const point = center(step.x, step.y);
      oval(gridArt, point.x, point.y, cell * style.corner, cell * style.corner, style.bend);
    }
  }
}

export function drawCrates(obstacles: readonly Point[], crates: Graphics, cell: number, center: Center): void {
  crates.clear();
  const edge = cell * THEME.skills.crateSize;
  for (const crate of obstacles) {
    const point = center(crate.x, crate.y);
    box(crates, point.x - edge / 2, point.y - edge / 2, edge, edge, radius.cell, palette.crate);
    crates.strokeColor = color(palette.crateGrain);
    crates.lineWidth = THEME.skills.line;
    crates.moveTo(point.x - edge * 0.32, point.y - edge * 0.3);
    crates.lineTo(point.x + edge * 0.32, point.y + edge * 0.3);
    crates.moveTo(point.x - edge * 0.31, point.y + edge * 0.17);
    crates.lineTo(point.x + edge * 0.31, point.y + edge * 0.17);
    crates.stroke();
  }
}

export function drawCage(g: Graphics, locked: boolean, cell: number): void {
  g.clear();
  if (!locked) return;
  g.node.angle = 0;
  const opacity = g.node.getComponent(UIOpacity);
  if (opacity) {
    Tween.stopAllByTarget(opacity);
    opacity.opacity = 255;
  }
  const half = cell * 0.41;
  g.strokeColor = color(terrain.gate.wood);
  g.lineWidth = Math.max(2, cell * 0.045);
  g.roundRect(-half, -half, half * 2, half * 2, radius.dot);
  for (const x of [-half * 0.57, half * 0.57]) {
    g.moveTo(x, -half);
    g.lineTo(x, half);
  }
  g.stroke();
  box(g, -half * 0.36, -half, half * 0.72, half * 0.46, radius.dot, terrain.gate.lock);
}
