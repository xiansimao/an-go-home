import type { Graphics } from 'cc';
import type { Kind } from '../core/board';
import { PIECES, THEME } from './theme';
import { box, color } from './ui-kit';

export function oval(g: Graphics, x: number, y: number, rx: number, ry: number, fill: string, alpha = 255): void {
  g.fillColor = color(fill, alpha);
  g.ellipse(x, y, rx, ry);
  g.fill();
}

export function polygon(g: Graphics, points: readonly (readonly [number, number])[], fill: string): void {
  g.fillColor = color(fill);
  g.moveTo(...points[0]);
  for (const point of points.slice(1)) g.lineTo(...point);
  g.close();
  g.fill();
}

export function drawRabbit(g: Graphics, x: number, y: number, unit: number, eyes = true): void {
  const { fill, face, stroke } = PIECES.a;
  for (const side of [-1, 1]) {
    oval(g, x + side * unit * 0.17, y + unit * 0.32, unit * 0.102, unit * 0.25, fill);
    oval(g, x + side * unit * 0.17, y + unit * 0.36, unit * 0.050, unit * 0.15, face);
  }
  oval(g, x, y, unit * 0.40, unit * 0.315, fill);
  drawFace(g, x, y, unit, stroke, face);
  if (eyes) drawEyes(g, 'a', x, y + unit * THEME.idle.eyeHeight, unit);
}

export function drawAnimal(g: Graphics, kind: Kind, unit: number): void {
  if (kind === 'a') { drawRabbit(g, 0, 0, unit, false); return; }
  let x = 0;
  const y = 0;
  const { fill, face, stroke } = PIECES[kind];
  if (kind === 'd') {
    oval(g, x + unit * 0.28, y + unit * 0.13, unit * 0.255, unit * 0.40, stroke);
    oval(g, x + unit * 0.29, y + unit * 0.16, unit * 0.19, unit * 0.31, fill);
    oval(g, x - unit * 0.15, y + unit * 0.27, unit * 0.094, unit * 0.19, fill);
    oval(g, x + unit * 0.06, y + unit * 0.29, unit * 0.09, unit * 0.17, fill);
    x -= unit * THEME.idle.squirrelFace;
  } else {
    for (const side of [-1, 1]) {
      if (kind === 'c') {
        polygon(g, [[x + side * unit * 0.39, y + unit * 0.05],
          [x + side * unit * 0.31, y + unit * 0.47], [x + side * unit * 0.04, y + unit * 0.23]], fill);
        polygon(g, [[x + side * unit * 0.29, y + unit * 0.16],
          [x + side * unit * 0.26, y + unit * 0.35], [x + side * unit * 0.14, y + unit * 0.21]], face);
      } else {
        oval(g, x + side * unit * 0.27, y + unit * 0.29, unit * 0.158, unit * 0.154, fill);
        oval(g, x + side * unit * 0.27, y + unit * 0.29, unit * 0.087, unit * 0.087, face);
      }
    }
  }
  oval(g, x, y, unit * 0.40, unit * 0.325, fill);
  if (kind === 'b') oval(g, x, y - unit * 0.105, unit * 0.18, unit * 0.13, face);
  drawFace(g, x, y, unit, stroke, face);
  if (kind === 'c') {
    g.strokeColor = color(stroke);
    g.lineWidth = Math.max(0.65, unit * 0.015);
    for (const side of [-1, 1]) {
      g.moveTo(x + side * unit * 0.24, y - unit * 0.045);
      g.lineTo(x + side * unit * 0.36, y - unit * 0.02);
      g.moveTo(x + side * unit * 0.24, y - unit * 0.10);
      g.lineTo(x + side * unit * 0.36, y - unit * 0.12);
    }
    g.stroke();
  }
}

export function drawEyes(g: Graphics, kind: Kind, x: number, y: number, unit: number): void {
  const center = kind === 'd' ? x - unit * THEME.idle.squirrelFace : x;
  for (const side of [-1, 1]) {
    oval(g, center + side * unit * 0.142, y, unit * 0.047, unit * 0.059, PIECES[kind].stroke);
  }
}

function drawFace(g: Graphics, x: number, y: number, unit: number, ink: string, cheek: string): void {
  for (const side of [-1, 1]) {
    oval(g, x + side * unit * 0.235, y - unit * 0.079, unit * 0.066, unit * 0.038, cheek);
  }
  oval(g, x, y - unit * 0.085, unit * 0.035, unit * 0.025, ink);
  g.strokeColor = color(ink);
  g.lineWidth = Math.max(0.8, unit * 0.023);
  g.moveTo(x - unit * 0.074, y - unit * 0.134);
  g.quadraticCurveTo(x, y - unit * 0.21, x + unit * 0.074, y - unit * 0.134);
  g.stroke();
}

export function drawHouse(g: Graphics, kind: Kind, x: number, y: number, unit: number): void {
  const style = PIECES[kind];
  const { houseShadow } = THEME.details;
  oval(g, x, y + unit * houseShadow.y, unit * houseShadow.w, unit * houseShadow.h, THEME.color.houseShadow);
  box(g, x - unit * 0.359, y - unit * 0.33, unit * 0.718, unit * 0.59, unit * 0.10, style.well);
  const localRoof: Record<Kind, readonly (readonly [number, number])[]> = {
    a: [[-.48, .12], [0, .50], [.48, .12], [.38, .05], [-.38, .05]],
    b: [[-.48, .13], [-.37, .33], [-.19, .43], [.19, .43], [.37, .33], [.48, .13], [.34, .04], [-.34, .04]],
    c: [[-.48, .12], [-.31, .46], [-.14, .36], [0, .42], [.14, .36], [.31, .46], [.48, .12], [.38, .05], [-.38, .05]],
    d: [[-.49, .10], [-.31, .36], [.31, .36], [.49, .10], [.39, .04], [-.39, .04]],
  };
  polygon(g, localRoof[kind].map(([dx, dy]) => [x + dx * unit, y + dy * unit] as const), style.fill);
  box(g, x - unit * 0.11, y - unit * 0.33, unit * 0.22, unit * 0.27, unit * 0.07, style.stroke);
  oval(g, x + unit * 0.047, y - unit * 0.22, unit * 0.019, unit * 0.019, THEME.color.halo);
  if (kind === 'a' || kind === 'b') {
    for (const side of [-1, 1]) {
      oval(g, x + side * unit * 0.066, y + unit * 0.24, unit * 0.049,
        unit * (kind === 'a' ? 0.087 : 0.049), style.stroke);
    }
  } else if (kind === 'c') {
    polygon(g, [[x - unit * 0.1, y + unit * 0.17], [x, y + unit * 0.30],
      [x + unit * 0.1, y + unit * 0.17]], style.stroke);
  } else {
    oval(g, x, y + unit * 0.22, unit * 0.078, unit * 0.074, style.stroke);
    oval(g, x + unit * 0.034, y + unit * 0.234, unit * 0.048, unit * 0.045, style.fill);
  }
}
