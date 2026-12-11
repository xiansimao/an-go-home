import { Graphics } from 'cc';
import type { Floor } from '../core/floors';
import { DIRECTIONS as ENTRANCES } from '../core/floors';
import { DIRECTIONS, THEME } from './theme';
import { box, color } from './ui-kit';

export function drawFloor(g: Graphics, floor: Floor, x: number, y: number, tile: number): void {
  const style = THEME.terrain[floor.type];
  const { terrainLip } = THEME.details;
  box(g, x - tile / 2, y - tile / 2, tile, tile, THEME.radius.cell, THEME.color.floorShadow);
  box(g, x - tile / 2, y - tile / 2 + terrainLip, tile, tile - terrainLip, THEME.radius.cell, style.fill);
  g.strokeColor = color(style.ink);
  g.lineWidth = tile * THEME.terrain.iconStroke;
  if (floor.type === 'portal') {
    g.circle(x, y, tile * 0.22);
    g.stroke();
    g.circle(x, y, tile * 0.13);
    g.stroke();
  } else if (floor.type === 'spring') {
    const theta = DIRECTIONS[floor.direction] * Math.PI / 180;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    const points = [[-0.28, -0.10], [-0.19, 0.10], [-0.1, -0.10], [-0.01, 0.10], [0.08, 0], [0.27, 0]];
    points.forEach(([u, v], i) => {
      const px = x + tile * (u * cos - v * sin);
      const py = y + tile * (u * sin + v * cos);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.stroke();
    g.moveTo(x + tile * (0.15 * cos - 0.12 * sin), y + tile * (0.15 * sin + 0.12 * cos));
    g.lineTo(x + tile * 0.27 * cos, y + tile * 0.27 * sin);
    g.lineTo(x + tile * (0.15 * cos + 0.12 * sin), y + tile * (0.15 * sin - 0.12 * cos));
    g.stroke();
  } else if (floor.type === 'turn') {
    const radius = tile * 0.26;
    const start = Math.PI / 2;
    const end = start - floor.degrees * Math.PI / 180;
    for (let i = 0; i <= 12; i++) {
      const angle = start + (end - start) * i / 12;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    const px = x + Math.cos(end) * radius;
    const py = y + Math.sin(end) * radius;
    const arrow = tile * 0.096;
    g.moveTo(px + Math.cos(end + 0.67) * arrow, py + Math.sin(end + 0.67) * arrow);
    g.lineTo(px, py);
    g.lineTo(px + Math.cos(end + 2.47) * arrow, py + Math.sin(end + 2.47) * arrow);
    g.stroke();
  } else if (floor.type === 'fork') {
    for (const entrance of ENTRANCES) {
      const exit = floor.exits[entrance];
      if (!exit) continue;
      const angle = DIRECTIONS[entrance] * Math.PI / 180;
      const fromX = -Math.cos(angle) * tile * 0.29;
      const fromY = -Math.sin(angle) * tile * 0.29;
      const dx = exit.to.x - floor.x;
      const dy = floor.y - exit.to.y;
      const toX = dx / Math.hypot(dx, dy) * tile * 0.30;
      const toY = dy / Math.hypot(dx, dy) * tile * 0.30;
      g.moveTo(x + fromX, y + fromY);
      g.quadraticCurveTo(x, y, x + toX, y + toY);
      g.moveTo(x + toX * 0.64 - toY * 0.28, y + toY * 0.64 + toX * 0.28);
      g.lineTo(x + toX, y + toY);
      g.lineTo(x + toX * 0.64 + toY * 0.28, y + toY * 0.64 - toX * 0.28);
      g.stroke();
    }
  } else {
    box(g, x - tile * 0.35, y - tile * 0.27, tile * 0.70, tile * 0.54, THEME.radius.cell, '#9EAE91', 146);
    for (const offset of [-0.08, 0.10]) {
      const py = y + tile * offset;
      g.moveTo(x - tile * 0.24, py);
      g.quadraticCurveTo(x - tile * 0.12, py + tile * 0.13, x, py);
      g.quadraticCurveTo(x + tile * 0.12, py - tile * 0.13, x + tile * 0.24, py);
      g.stroke();
    }
  }
}
