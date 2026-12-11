import { Color, Graphics, Node, UIOpacity, Vec3, tween } from 'cc';
import type { Tween } from 'cc';
import { oval, polygon } from './forest-art';
import { THEME } from './theme';
import { color, nodeAt } from './ui-kit';
import { LANDSCAPE, LIGHT_PALETTES } from './landscape-theme';
import type { ForestPalette } from './landscape-theme';
import { LOCAL_LIGHT, localPhase } from '../platform/daylight';
import type { DayPhase } from '../platform/daylight';
import { BackgroundAnimals } from './background-animals';

const { screen, forest } = THEME;

interface Scenery {
  readonly node: Node;
  readonly opacity: UIOpacity;
  readonly loops: Tween<Node>[];
}

export class ForestBackdrop {
  private readonly root: Node;
  private readonly animals: BackgroundAnimals;
  private current: Scenery;
  private outgoing?: Scenery;
  private fade?: Tween<UIOpacity>;
  private phase: DayPhase;
  private foreground = true;
  private reduced = false;

  public constructor(canvas: Node) {
    const background = nodeAt(canvas, 'Forest backdrop', 0, 0, screen.width, screen.height);
    this.root = nodeAt(background, 'Landscape layers', 0, 0, screen.width, screen.height);
    this.phase = localPhase(new Date());
    this.current = this.makeScenery(this.phase);
    this.animals = new BackgroundAnimals(background, this.phase);
    this.sync();
  }

  private makeScenery(phase: DayPhase): Scenery {
    const root = nodeAt(this.root, 'Landscape ' + phase, 0, 0, screen.width, screen.height);
    const opacity = root.addComponent(UIOpacity);
    const loops: Tween<Node>[] = [];
    const palette = LIGHT_PALETTES[phase];
    const paint = nodeAt(root, 'Landscape shapes', 0, 0, screen.width, screen.height).addComponent(Graphics);
    this.paintLandscape(paint, palette, phase);
    for (const config of forest.clouds) {
      const node = nodeAt(root, 'Drifting cloud', config.x, config.y, 130, 44);
      const g = node.addComponent(Graphics);
      this.paintCloud(g, palette);
      const drift = tween(node)
        .to(config.period / 2, { position: new Vec3(config.x + config.travel, config.y + 4, 0) }, { easing: 'sineInOut' })
        .to(config.period / 2, { position: new Vec3(config.x, config.y, 0) }, { easing: 'sineInOut' })
        .union().repeatForever().start(config.phase);
      loops.push(drift);
    }
    for (const config of forest.plants) {
      const node = nodeAt(root, 'Swaying plants', config.x, config.y, 64, 68);
      const g = node.addComponent(Graphics);
      for (const side of [-1, 1]) {
        polygon(g, [[0, 0], [side * 27, 15], [side * 30, 39],
          [side * 13, 29], [side * 6, 11]], palette.leaf);
      }
      polygon(g, [[-3, 0], [-12, 36], [0, 59], [12, 39], [6, 14]], palette.leafLight);
      const sway = tween(node)
        .to(config.period / 2, { angle: config.angle, scale: new Vec3(1, 1.05, 1) }, { easing: 'sineInOut' })
        .to(config.period / 2, { angle: -config.angle, scale: Vec3.ONE }, { easing: 'sineInOut' })
        .union().repeatForever().start(config.phase);
      loops.push(sway);
    }
    if (this.reduced) loops[0]?.timeScale(forest.reducedRate);
    return { node: root, opacity, loops };
  }

  private paintCloud(g: Graphics, palette: ForestPalette): void {
    const { shade, body, rim, shadowAlpha, rimAlpha } = LANDSCAPE.cloudShape;
    for (const [x, y, w, h] of shade) oval(g, x, y, w, h, palette.cloud[0], shadowAlpha);
    for (const [x, y, w, h] of body) oval(g, x, y, w, h, palette.cloud[1]);
    for (const [x, y, w, h] of rim) oval(g, x, y, w, h, palette.cloud[2], rimAlpha);
  }

  private paintLandscape(g: Graphics, palette: ForestPalette, phase: DayPhase): void {
    const bands = forest.bands;
    const band = screen.height / bands;
    const halfW = screen.width / 2 + forest.bleed;
    const halfH = screen.height / 2;
    g.fillColor = color(palette.sky[0]);
    g.rect(-halfW, -halfH - forest.bleed, halfW * 2, forest.bleed + 1);
    g.fill();
    g.fillColor = color(palette.sky[3]);
    g.rect(-halfW, halfH, halfW * 2, forest.bleed);
    g.fill();
    for (let i = 0; i < bands; i++) {
      const sample = i * 3 / (bands - 1);
      const stop = Math.min(2, Math.floor(sample));
      g.fillColor = Color.lerp(new Color(), color(palette.sky[stop]), color(palette.sky[stop + 1]), sample - stop);
      g.rect(-halfW, -halfH + i * band, halfW * 2, band + 1);
      g.fill();
    }
    if (phase === 'night') {
      for (const [x, y, radius] of LANDSCAPE.stars) oval(g, x, y, radius, radius, palette.light);
    }
    const { x, y, radius } = LANDSCAPE.skyBody[phase];
    for (const { size, alpha } of LANDSCAPE.halos) {
      oval(g, x, y, radius * size, radius * size, palette.halo, phase === 'night' ? Math.floor(alpha / 2) : alpha);
    }
    oval(g, x, y, radius, radius, palette.light);
    if (phase === 'night') {
      for (const [dx, dy, size] of LANDSCAPE.moonMarks) {
        oval(g, x + dx * radius, y + dy * radius, size * radius, size * radius, palette.cloud[1], LANDSCAPE.moonMarkAlpha);
      }
    } else {
      const glint = LANDSCAPE.sunGlint;
      oval(g, x + radius * glint.x, y + radius * glint.y, radius * glint.size, radius * glint.size, palette.light, glint.alpha);
    }
    for (const ridge of forest.ridges) oval(g, ridge.x, ridge.y, ridge.w, ridge.h, palette.ridge);
    for (const tree of forest.distantTrees) {
      const { x, y, s } = tree;
      polygon(g, [[x, y + s * 1.9], [x - s * 0.58, y + s * 0.18], [x - s * 0.25, y + s * 0.31],
        [x - s * 0.67, y - s * 0.19], [x + s * 0.67, y - s * 0.19], [x + s * 0.25, y + s * 0.31],
        [x + s * 0.58, y + s * 0.18]], palette.trees);
      const shadow = LANDSCAPE.treeShade;
      oval(g, x, y + s * shadow.y, s * shadow.w, s * shadow.h, palette.ridgeShade);
    }
    LANDSCAPE.meadow.forEach((hill, i) =>
      oval(g, hill.x, hill.y, hill.w, hill.h, i === 1 ? palette.meadow : palette.meadowShade));
    for (const [path, fill] of [[forest.path.edge, palette.pathEdge], [forest.path.inset, palette.path]] as const) {
      g.fillColor = color(fill);
      const [startX, startY] = path.start;
      g.moveTo(startX, startY);
      for (const curve of path.curves) {
        const [x1, y1, x2, y2, x, y] = curve;
        g.bezierCurveTo(x1, y1, x2, y2, x, y);
      }
      g.close();
      g.fill();
    }
    for (const [x, y, size] of forest.specks) oval(g, x, y, size, size * 0.42, palette.grass);
    for (const [x, y, size] of LANDSCAPE.grassTufts) {
      polygon(g, LANDSCAPE.tuft.map(([u, v]) => [x + u * size, y + v * size] as const), palette.grass);
    }
    for (const [x, y, size] of LANDSCAPE.stones) {
      oval(g, x, y - size * 0.22, size * 1.18, size * 0.38, palette.grass);
      oval(g, x, y, size, size * 0.61, palette.rock);
    }
    const flower = LANDSCAPE.flowers;
    for (const [x, y] of forest.flowers) {
      oval(g, x, y, flower.stemW, flower.stemH, palette.leaf);
      oval(g, x, y + flower.height, flower.petalW, flower.petalH, palette.flower);
      oval(g, x, y + flower.height, flower.center, flower.center, palette.light);
    }
  }

  public reduce(): void {
    if (this.reduced) return;
    this.reduced = true;
    this.current.loops[0]?.timeScale(forest.reducedRate);
    this.outgoing?.loops[0]?.timeScale(forest.reducedRate);
    this.syncTime();
    this.sync();
  }

  public setForeground(foreground: boolean): void {
    this.foreground = foreground;
    if (foreground) {
      this.syncTime();
      this.fade?.resume();
    } else {
      this.fade?.pause();
    }
    this.sync();
  }

  public syncTime(): void {
    if (!this.foreground) return;
    const phase = localPhase(new Date(), this.reduced);
    if (phase === this.phase) return;
    this.fade?.stop();
    this.retireOutgoing();
    this.outgoing = this.current;
    this.phase = phase;
    this.current = this.makeScenery(phase);
    this.current.opacity.opacity = 0;
    this.animals.setPhase(phase);
    this.sync();
    this.fade = tween(this.current.opacity)
      .to(LOCAL_LIGHT.transitionSeconds, { opacity: 255 }, { easing: 'sineInOut' })
      .call(() => { this.fade = undefined; this.retireOutgoing(); }).start();
  }

  private sync(): void {
    this.animals.setMotion(this.foreground, this.reduced);
    for (const layer of [this.current, this.outgoing]) {
      layer?.loops.forEach((loop, i) => {
        if (this.foreground && (!this.reduced || i === 0)) loop.resume();
        else loop.pause();
      });
    }
  }

  private retireOutgoing(): void {
    if (!this.outgoing) return;
    this.outgoing.loops.forEach(loop => loop.stop());
    this.outgoing.node.active = false;
    this.outgoing.node.destroy();
    this.outgoing = undefined;
    this.current.opacity.opacity = 255;
  }

  public dispose(): void {
    this.fade?.stop();
    this.retireOutgoing();
    this.current.loops.forEach(loop => loop.stop());
    this.animals.dispose();
  }
}
