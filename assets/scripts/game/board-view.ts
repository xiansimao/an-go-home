import { Graphics, Label, Mask, Node, Tween, UIOpacity, UITransform, Vec3, sys, tween } from 'cc';
import type { EventTouch } from 'cc';
import { BoardInput } from './board-input';
import { drawRoads, drawCrates, drawCage } from './board-renderer';
import type { Attempt } from '../core/progress';
import { canUseSkill, isCaged, isPressed, move, SKILL_SUFFIX } from '../core/board';
import type { Board, FloorEffect, Level, Move, Piece, Point, Skill } from '../core/board';
import type { Floor } from '../core/floors';
import { drawFloor } from './floor-art';
import { drawAnimal, drawEyes, drawHouse, oval } from './forest-art';
import { AnimalIdle } from './animal-idle';
import { DIRECTIONS, PIECES, THEME } from './theme';
import { action, box, color, label, nodeAt, outlined, readingPanel } from './ui-kit';
import type { Action } from './ui-kit';
import { drawHintIcon, drawHomeIcon, drawSkillIcon, makeWordmark } from './nav-art';

const { screen, layout, radius, motion, size, terrain, teaching, token: tokenStyle, color: palette } = THEME;

function glyph(g: Graphics, locked: boolean, frame: number): void {
  g.lineWidth = size.glyphStroke;
  if (locked) {
    g.moveTo(-frame * 0.5, 0);
    g.lineTo(-frame * 0.11, -frame * 0.36);
    g.lineTo(frame * 0.59, frame * 0.41);
  } else {
    g.moveTo(-frame * 0.58, 0);
    g.lineTo(frame * 0.58, 0);
    g.moveTo(frame * 0.13, frame * 0.39);
    g.lineTo(frame * 0.58, 0);
    g.lineTo(frame * 0.13, -frame * 0.39);
  }
  g.stroke();
}

interface TokenView {
  readonly node: Node;
  readonly art: Graphics;
  readonly skillBadge: Label;
  readonly cage: Graphics;
  readonly animal: Node;
  readonly animalArt: Graphics;
  readonly eyes: Graphics;
  readonly idle: AnimalIdle;
  readonly directionNode: Node;
  readonly directionArt: Graphics;
  styleKey: string;
}

export interface BoardActions {
  tap(id: string): void;
  advance(): void;
  restart(): void;
  hint(): void;
  skill(skill: Skill): void;
  terrain(floor?: Floor): void;
  feedback(): void;
  home(): void;
}

export class BoardView {
  private readonly viewport: Node;
  private readonly boardMask: Mask;
  private readonly grid: Node;
  private readonly gridArt: Graphics;
  private readonly liveFloors: Node;
  private readonly links: Graphics;
  private readonly floorViews = new Map<string, { node: Node; badge: Label; opacity: UIOpacity; markers?: Node }>();
  private readonly crates: Graphics;
  private readonly skillArt: Graphics;
  private readonly progress: Label;
  private readonly tutorialBadge: Node;
  private readonly floorBadges: Node;
  private readonly lights: Label;
  private readonly meter: Graphics;
  private readonly steps: Label;
  private readonly status: Label;
  private readonly statusPanel: Node;
  private readonly statusArt: Graphics;
  private readonly statusOpacity: UIOpacity;
  private readonly nextButton: Action;
  private readonly resetButton: Action;
  private readonly hintButton: Action;
  private readonly terrainButton: Action;
  private readonly feedbackButton: Action;
  private readonly zoomButton: Action;
  private readonly skillButtons: Readonly<Record<Skill, Action>>;
  private readonly header: Node;
  private readonly homeIcon: Node;
  private readonly wordmark: Node;
  private readonly tokens = new Map<string, TokenView>();
  private readonly pieces: Node;
  private level: Level | undefined;
  private lastRail = -1;
  private celebrated: string | undefined;
  private cell = 0;
  private offsetX = 0;
  private offsetY = 0;
  private foreground = true;
  private reduced = false;
  private attempt?: Attempt;
  private statusTimer?: ReturnType<typeof setTimeout>;
  private actionY: number = layout.actionY;
  private compactStatus = false;
  private zoom = 1;
  private pan?: { pointer: number; x: number; y: number; gridX: number; gridY: number; dragged: boolean };
  private readonly input = new BoardInput({
    attempt: () => this.attempt,
    previewTap: id => this.previewTap(id),
    previewSkill: id => this.previewSkill(id),
    clearPreview: restore => { this.skillArt.clear(); if (restore) this.hideMessage(); },
    submit: id => this.actions.tap(id),
  });

  public constructor(root: Node, private readonly actions: BoardActions) {
    const { titleWidth } = layout;
    const { reading } = THEME;
    this.header = nodeAt(root, 'Floating header', 0, 0, screen.width, screen.height);
    this.wordmark = makeWordmark(this.header, layout.titleX, layout.headerY, titleWidth, layout.titleHeight, size.title * 0.88);
    this.homeIcon = action(this.header, 'Back home', '', layout.headerButtonX, layout.headerY,
      layout.headerButtonW, layout.headerButtonH, false, () => this.actions.home(), size.small,
      { draw: drawHomeIcon, x: 0, floating: true }).node;
    this.progress = outlined(label(this.header, 'Progress', '', -127, layout.summaryY, 146, 30, size.body,
      palette.ink, Label.HorizontalAlign.LEFT));
    this.tutorialBadge = nodeAt(root, 'Tutorial badge', teaching.x, layout.summaryY, teaching.width, teaching.height);
    box(this.tutorialBadge.addComponent(Graphics), -teaching.width / 2, -teaching.height / 2,
      teaching.width, teaching.height, radius.button, palette.success);
    label(this.tutorialBadge, 'Tutorial', '教学关卡', 0, 0, teaching.width, teaching.height, size.small);
    this.lights = outlined(label(this.header, 'Lights', '', 115, layout.summaryY, 174, 30, size.body,
      palette.ink, Label.HorizontalAlign.RIGHT));
    this.meter = nodeAt(root, 'Progress Rail', 0, layout.railY, layout.boardW, layout.railHeight).addComponent(Graphics);

    const frame = nodeAt(root, 'Window Frame', 0, layout.boardY, layout.boardW, layout.boardH);
    const back = frame.addComponent(Graphics);
    const { boardW, boardH, gridW, gridH, shadowOffset, trayInset } = layout;
    box(back, -boardW / 2, -boardH / 2 - shadowOffset * 2, boardW, boardH, radius.board, palette.shadow);
    box(back, -boardW / 2, -boardH / 2, boardW, boardH, radius.board, palette.wood);
    const bevel = THEME.details.frameBevel;
    box(back, -boardW / 2 + bevel, -boardH / 2 + bevel, boardW - 2 * bevel, boardH - 2 * bevel,
      radius.board - bevel, palette.tray);
    box(back, -gridW / 2 - trayInset, -gridH / 2 - trayInset,
      gridW + trayInset * 2, gridH + trayInset * 2, radius.tray, palette.gridBed);

    this.viewport = nodeAt(frame, 'Board viewport', 0, 0, gridW, gridH);
    this.boardMask = this.viewport.addComponent(Mask);
    this.boardMask.type = Mask.Type.GRAPHICS_RECT;
    this.boardMask.enabled = false;
    this.viewport.on(Node.EventType.TOUCH_START, this.beginPan, this, true);
    this.viewport.on(Node.EventType.TOUCH_MOVE, this.movePan, this, true);
    this.viewport.on(Node.EventType.TOUCH_END, this.endPan, this, true);
    this.viewport.on(Node.EventType.TOUCH_CANCEL, this.endPan, this, true);
    this.grid = nodeAt(this.viewport, 'Grid', 0, 0, gridW, gridH);
    this.grid.on(Node.EventType.TOUCH_START, this.beginPan, this);
    this.grid.on(Node.EventType.TOUCH_MOVE, this.movePan, this);
    this.grid.on(Node.EventType.TOUCH_END, this.endPan, this);
    this.grid.on(Node.EventType.TOUCH_CANCEL, this.endPan, this);
    this.gridArt = this.grid.addComponent(Graphics);
    this.liveFloors = nodeAt(this.grid, 'Timed terrain', 0, 0, gridW, gridH);
    this.links = nodeAt(this.grid, 'Animal switches', 0, 0, gridW, gridH).addComponent(Graphics);
    this.floorBadges = nodeAt(this.grid, 'Floor markers', 0, 0, gridW, gridH);
    this.crates = nodeAt(this.grid, 'Crates', 0, 0, gridW, gridH).addComponent(Graphics);
    this.skillArt = nodeAt(this.grid, 'Skill preview', 0, 0, gridW, gridH).addComponent(Graphics);
    this.pieces = nodeAt(this.grid, 'Pieces', 0, 0, gridW, gridH);
    readingPanel(root, 'Step count panel', layout.stepsY, reading.stepsW, reading.lineH);
    this.steps = label(root, 'Steps', '', 0, layout.stepsY, layout.boardW, 30, size.body, palette.muted);
    const statusPanel = this.statusPanel = nodeAt(root, 'Status Panel', 0, layout.messageY, layout.messageW, layout.messageH);
    this.statusArt = statusPanel.addComponent(Graphics);
    this.statusOpacity = statusPanel.addComponent(UIOpacity);
    this.status = label(statusPanel, 'Status', '', 0, 0, layout.messageW - 24, layout.messageH, size.body);
    const { actionW, actionH, actionY, actionOffset, footerY, footerW, footerH } = layout;
    this.nextButton = action(root, 'Next', '', actionOffset, actionY, actionW, actionH, true, () => this.actions.advance());
    this.hintButton = action(root, 'Hint', '提示', actionOffset, actionY, actionW, actionH, true,
      () => this.actions.hint(), size.body, { draw: drawHintIcon, x: THEME.wordmark.iconX });
    this.resetButton = action(root, 'Restart', '', 0, actionY, actionW, actionH, false, () => this.actions.restart());

    this.terrainButton = action(root, 'Terrain info', '地形', 0, footerY, footerW, footerH, false,
      () => this.actions.terrain(), size.small);
    this.feedbackButton = action(root, 'Feedback', '反馈', 0, footerY, footerW, footerH, false,
      () => this.actions.feedback(), size.small);
    this.zoomButton = action(root, 'Board zoom', '放大', 0, footerY, footerW, footerH, false,
      () => this.toggleZoom(), size.small);
    this.zoomButton.node.active = false;
    const skillButton = (skill: Skill): Action => action(root, skill === 'jump' ? 'Jump info' : 'Break info',
      '', 0, footerY, layout.skillW, footerH, false, () => this.actions.skill(skill), size.small,
      { x: 0, floating: true, draw: (g, enabled) => drawSkillIcon(g, skill, enabled) });
    this.skillButtons = { jump: skillButton('jump'), break: skillButton('break') };
    this.terrainButton.node.active = this.skillButtons.jump.node.active = this.skillButtons.break.node.active = false;
    this.positionHeader();
  }

  public positionHeader(): void {
    const safe = sys.getSafeAreaRect(false);
    const top = safe.y + safe.height - screen.height / 2;
    const left = safe.x - screen.width / 2;
    const y = Math.min(layout.headerY, top - layout.headerButtonH / 2 - layout.safeMargin);
    const x = Math.max(layout.headerButtonX, left + layout.headerButtonW / 2 + layout.safeMargin);
    this.homeIcon.setPosition(x, y);
    const right = safe.x + safe.width - screen.width / 2 - layout.safeMargin;
    const start = x + layout.headerButtonW / 2;
    const width = Math.max(0, Math.min(layout.titleWidth, right - start));
    const scale = width / layout.titleWidth;
    const titleX = Math.min(right - width / 2, Math.max(layout.titleX, start + width / 2));
    this.wordmark.setScale(scale, scale, 1);
    this.wordmark.setPosition(titleX, y);
    const footerY = Math.max(layout.footerY, safe.y - screen.height / 2 + layout.footerH / 2 + layout.safeMargin);
    this.actionY = Math.max(layout.actionY, footerY + (layout.footerH + layout.actionH) / 2 + layout.footerGap);
    this.nextButton.node.setPosition(layout.actionOffset, this.actionY);
    this.hintButton.node.setPosition(layout.actionOffset, this.actionY);
    this.resetButton.node.setPosition(-layout.actionOffset, this.actionY);
    const buttons = [this.terrainButton, this.skillButtons.jump, this.skillButtons.break, this.zoomButton, this.feedbackButton]
      .filter(button => button.node.active);
    const gap = Math.min(102, (right - left - layout.footerW) / Math.max(1, buttons.length - 1));
    buttons.forEach((button, i) => button.node.setPosition((i - (buttons.length - 1) / 2) * gap, footerY));
    const messageY = Math.max(layout.messageY, this.actionY + layout.actionH / 2 + layout.messageH / 2 + 3);
    this.compactStatus = messageY + layout.messageH / 2 > layout.stepsY - 13;
    this.statusPanel.setPosition(0, this.compactStatus ? layout.stepsY : messageY);
    this.steps.node.active = !this.compactStatus || !this.statusPanel.active;
  }

  public setHintEnabled(value: boolean): void { this.hintButton.setEnabled(value); }

  private center(x: number, y: number): Vec3 {
    return new Vec3(this.offsetX + x * this.cell, this.offsetY - y * this.cell, 0);
  }

  private pointerInBoard(event: EventTouch): Vec3 {
    const { x, y } = event.getUILocation();
    return this.viewport.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(x, y));
  }

  private beginPan(event: EventTouch): void {
    if (this.zoom === 1 || this.pan) return;
    const p = this.pointerInBoard(event);
    const { x: gridX, y: gridY } = this.grid.position;
    this.pan = { pointer: event.getID() ?? -1, x: p.x, y: p.y, gridX, gridY, dragged: false };
  }

  private movePan(event: EventTouch): void {
    const pan = this.pan;
    if (!pan || event.getID() !== pan.pointer || !this.level) return;
    const p = this.pointerInBoard(event);
    if (!pan.dragged && Math.hypot(p.x - pan.x, p.y - pan.y) < THEME.boardCamera.dragThreshold) return;
    pan.dragged = true;
    this.input.clear(true);
    const capX = Math.max(0, (this.level.width * this.cell * this.zoom - layout.gridW) / 2);
    const capY = Math.max(0, (this.level.height * this.cell * this.zoom - layout.gridH) / 2);
    this.grid.setPosition(Math.max(-capX, Math.min(capX, pan.gridX + p.x - pan.x)),
      Math.max(-capY, Math.min(capY, pan.gridY + p.y - pan.y)));
    event.propagationStopped = true;
  }

  private endPan(event: EventTouch): void {
    if (this.pan?.pointer !== event.getID()) return;
    if (this.pan.dragged) event.propagationStopped = true;
    this.pan = undefined;
  }

  private toggleZoom(): void {
    if (!this.zoomButton.node.active) return;
    const { minCell, maxZoom } = THEME.boardCamera;
    this.zoom = this.zoom > 1 ? 1 : Math.min(maxZoom, minCell / this.cell);
    this.pan = undefined;
    this.input.clear();
    this.grid.setScale(this.zoom, this.zoom, 1);
    this.boardMask.enabled = this.zoom > 1;
    this.grid.setPosition(0, 0);
    this.zoomButton.text.string = this.zoom > 1 ? '全景' : '放大';
    if (this.zoom > 1) this.message('拖动看棋盘，轻点让动物走', 'neutral', false, true);
  }

  private buildGrid(level: Level): void {
    this.stopMotion();
    this.pan = undefined;
    this.zoom = 1;
    this.boardMask.enabled = false;
    this.grid.setScale(1, 1, 1);
    this.grid.setPosition(0, 0);
    this.zoomButton.text.string = '放大';
    for (const child of this.pieces.children.slice()) {
      Tween.stopAllByTarget(child);
      child.removeFromParent();
      child.destroy();
    }
    this.tokens.clear();
    this.floorViews.clear();
    for (const child of this.liveFloors.children.slice()) {
      child.removeFromParent();
      child.destroy();
    }
    for (const child of this.floorBadges.children.slice()) {
      child.removeFromParent();
      child.destroy();
    }
    this.gridArt.clear();
    this.cell = Math.floor(Math.min(layout.maxCell, layout.gridW / level.width, layout.gridH / level.height));
    this.offsetX = -((level.width - 1) * this.cell) / 2;
    this.offsetY = ((level.height - 1) * this.cell) / 2;
    const tile = this.cell - layout.cellGap;
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        const point = this.center(x, y);
        const wall = level.walls.some(item => item.x === x && item.y === y);
        box(this.gridArt, point.x - tile / 2, point.y - tile / 2, tile, tile, radius.cell,
          wall ? palette.wall : palette.cell);
        if (wall) {
          oval(this.gridArt, point.x, point.y, tile * 0.30, tile * 0.20, palette.wallDetail);
          oval(this.gridArt, point.x, point.y, tile * 0.23, tile * 0.14, palette.wall);
          oval(this.gridArt, point.x, point.y, tile * 0.13, tile * 0.078, palette.wallDetail);
        }
      }
    }
    this.drawRoads(level);
    for (const floor of level.floors) {
      const point = this.center(floor.x, floor.y);
      if (!floor.id) drawFloor(this.gridArt, floor, point.x, point.y, tile);
      else {
        const node = nodeAt(this.liveFloors, floor.id, point.x, point.y, this.cell, this.cell);
        const art = node.addComponent(Graphics);
        drawFloor(art, floor, 0, 0, tile);
        const { gate } = terrain;
        const edge = tile * gate.badge;
        const offset = (tile - edge) / 2;
        oval(art, offset, offset, edge / 2, edge / 2, terrain[floor.type].ink);
        const badge = label(node, 'Uses remaining', '', offset, offset, edge, edge, gate.badgeFont, palette.cell);
        node.on(Node.EventType.TOUCH_END, () => this.actions.terrain(floor));
        this.floorViews.set(floor.id, { node, badge, opacity: node.addComponent(UIOpacity) });
      }
    }
    for (const target of level.targets) {
      const point = this.center(target.x, target.y);
      drawHouse(this.gridArt, target.kind, point.x, point.y, tile * tokenStyle.houseScale);
    }
    this.drawFloorKey(level.floors, tile);
    level.pieces.forEach((piece, index) => {
      const p = this.center(piece.x, piece.y);
      const node = nodeAt(this.pieces, piece.id, p.x, p.y, this.cell, this.cell);
      const art = node.addComponent(Graphics);
      const animal = nodeAt(node, 'Animal', 0, 0, this.cell, this.cell);
      const head = nodeAt(animal, 'Head pivot', 0, 0, this.cell, this.cell);
      const animalArt = head.addComponent(Graphics);
      const eyes = nodeAt(head, 'Eyes', 0, 0, this.cell, this.cell);
      const directionNode = nodeAt(node, 'Direction', 0, -this.cell * 0.17, this.cell / 2, this.cell / 2);
      const { markerOffset, markerSize, markerFont } = THEME.skills;
      const badgeSize = this.cell * markerSize;
      const skillMarker = nodeAt(node, 'Skill marker', this.cell * markerOffset, this.cell * markerOffset, badgeSize, badgeSize);
      oval(skillMarker.addComponent(Graphics), 0, 0, badgeSize / 2, badgeSize / 2, palette.card);
      const skillBadge = label(skillMarker, 'Skill availability', piece.kind === 'a' ? '跳' : '击',
        0, 0, badgeSize, badgeSize, markerFont, palette.skill);
      const cage = nodeAt(node, 'Cage overlay', 0, 0, this.cell, this.cell).addComponent(Graphics);
      this.tokens.set(piece.id, { node, art, animal, animalArt, eyes: eyes.addComponent(Graphics),
        idle: new AnimalIdle(eyes, animal, index, 1, head), directionNode, directionArt: directionNode.addComponent(Graphics),
        styleKey: '', skillBadge, cage });
      node.on(Node.EventType.TOUCH_START, (event: EventTouch) => this.input.start(piece.id, event));
      node.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => this.input.move(event));
      node.on(Node.EventType.TOUCH_CANCEL, (event: EventTouch) => {
        if (this.input.owns(event)) this.input.clear(true);
      });
      node.on(Node.EventType.TOUCH_END, (event: EventTouch) => this.input.end(piece.id, event));
    });
    this.level = level;
  }

  private drawRoads(level: Level): void {
    drawRoads(level, this.gridArt, this.cell, (x, y) => this.center(x, y));
  }

  private drawFloorKey(floors: readonly Floor[], tile: number): void {
    const exits = new Map<string, number>();
    let portal = 0;
    for (const floor of floors) {
      if (floor.type === 'mud' || floor.type === 'fork') continue;
      if (floor.type === 'portal' && floor.id) {
        const floorView = this.floorViews.get(floor.id);
        if (floorView) {
          const markers = nodeAt(this.floorBadges, 'Portal marker pair', 0, 0, layout.gridW, layout.gridH);
          const mark = String.fromCharCode(65 + portal++);
          this.floorMarker(floor, mark, tile, terrain.portal.ink, -1, 0, false, markers);
          this.floorMarker(floor.to, mark, tile, terrain.portal.ink, 1, 0, false, markers);
          floorView.markers = markers;
        }
        continue;
      }
      if (floor.id) continue;
      if (floor.type !== 'portal') {
        const text = floor.type === 'turn' ? floor.degrees + '°' : String(floor.distance);
        this.floorMarker(floor, text, tile, terrain[floor.type].ink, 1, 0, floor.type === 'turn');
        continue;
      }
      const number = String(++portal);
      this.floorMarker(floor, number, tile, terrain.portal.ink, -1);
      const key = floor.to.x + ',' + floor.to.y;
      const slot = exits.get(key) ?? 0;
      this.floorMarker(floor.to, number, tile, terrain.portal.ink, 1, slot);
      exits.set(key, slot + 1);
    }
  }

  private previewTap(id: string): void {
    if (!this.attempt) return;
    const { level, board } = this.attempt;
    const piece = board.pieces.find(item => item.id === id);
    if (!piece) return;
    if (level.partnerships?.length) {
      const preview = move(level, board, id);
      const origin = this.center(piece.x, piece.y);
      this.skillArt.strokeColor = color(terrain.gate.accent);
      this.skillArt.lineWidth = THEME.skills.line;
      this.skillArt.circle(origin.x, origin.y, this.cell * THEME.skills.previewRadius);
      if (preview.status === 'moved') {
        const to = this.center(preview.to.x, preview.to.y);
        this.skillArt.moveTo(origin.x, origin.y);
        this.skillArt.lineTo(to.x, to.y);
        this.skillArt.circle(to.x, to.y, this.cell * THEME.skills.previewRadius);
      }
      this.skillArt.stroke();
    }
  }

  private previewSkill(id: string): void {
    if (!this.attempt) return;
    const { level, board } = this.attempt;
    this.skillArt.clear();
    const preview = move(level, board, id + SKILL_SUFFIX);
    if (preview.status !== 'moved') {
      this.message(preview.status === 'budget' ? '剩余步数不足' : '这里暂时用不了技能', 'warning');
      return;
    }
    const from = this.center(preview.from.x, preview.from.y);
    const point = preview.broken ?? preview.entered ?? preview.to;
    const to = this.center(point.x, point.y);
    this.skillArt.strokeColor = color(palette.skill);
    this.skillArt.lineWidth = THEME.skills.line;
    this.skillArt.moveTo(from.x, from.y);
    this.skillArt.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 +
      (preview.skill === 'jump' ? this.cell * THEME.skills.jumpHeight : 0), to.x, to.y);
    this.skillArt.circle(to.x, to.y, this.cell * THEME.skills.previewRadius);
    this.skillArt.stroke();
    if (preview.broken) {
      const d = this.cell * THEME.skills.previewRadius;
      this.skillArt.moveTo(to.x - d * 0.47, to.y + d * 0.68);
      this.skillArt.lineTo(to.x + d * 0.1, to.y + d * 0.13);
      this.skillArt.lineTo(to.x - d * 0.2, to.y - d * 0.1);
      this.skillArt.lineTo(to.x + d * 0.54, to.y - d * 0.68);
      this.skillArt.stroke();
    }
    this.message(preview.skill === 'jump' ? '松手跳到标记位置' : '松手击碎前方木箱');
  }

  private drawCrates(obstacles: readonly Point[]): void {
    drawCrates(obstacles, this.crates, this.cell, (x, y) => this.center(x, y));
  }

  private floorMarker(point: Point, text: string, tile: number, ink: string, side = 1, slot = 0, wide = false,
                      parent = this.floorBadges): void {
    const at = this.center(point.x, point.y);
    const edge = tile * terrain.markerRadius * 2;
    const x = at.x + tile * terrain.marker * side - slot * edge;
    const y = at.y + tile * terrain.marker;
    const w = wide ? edge * 1.55 : edge;
    const badge = nodeAt(parent, 'Floor detail', wide ? x - edge * 0.16 : x, y, w, edge);
    oval(badge.addComponent(Graphics), 0, 0, w / 2, edge / 2, ink);
    label(badge, 'Floor number', text, 0, 0, w, edge,
      Math.max(terrain.markerMinFont, Math.floor(tile * terrain.markerFont)), palette.cell);
  }

  private paintToken(token: TokenView, piece: Piece, highlight: boolean): void {
    const key = String(piece.locked) + String(highlight) + piece.direction;
    if (token.styleKey === key) return;
    token.styleKey = key;
    const style = PIECES[piece.kind];
    const edge = this.cell - layout.tokenGap;
    token.art.clear();
    token.directionArt.clear();
    if (highlight) {
      const halo = edge + tokenStyle.haloPadding * 2;
      box(token.art, -halo / 2, -halo / 2, halo, halo, radius.token, palette.halo);
    }
    if (piece.locked) {
      oval(token.art, edge * tokenStyle.homeX, edge * tokenStyle.homeY,
        edge * tokenStyle.homeGlow, edge * tokenStyle.homeGlow, palette.halo);
    } else {
      const { animalShadow } = THEME.details;
      oval(token.art, 0, edge * animalShadow.y, edge * animalShadow.w, edge * animalShadow.h, palette.tokenShadow);
    }
    const unit = edge * (piece.locked ? tokenStyle.homeScale : tokenStyle.normalScale);
    token.animal.setPosition(piece.locked ? edge * tokenStyle.homeX : 0,
      piece.locked ? edge * tokenStyle.homeY : edge * 0.075, 0);
    token.animalArt.clear();
    token.eyes.clear();
    token.eyes.node.setPosition(0, unit * THEME.idle.eyeHeight, 0);
    drawAnimal(token.animalArt, piece.kind, unit);
    drawEyes(token.eyes, piece.kind, 0, 0, unit);
    token.directionNode.setPosition(piece.locked ? -edge * 0.30 : 0, edge * tokenStyle.arrowY, 0);
    token.directionNode.angle = piece.locked ? 0 : DIRECTIONS[piece.direction];
    const badge = edge * tokenStyle.arrowRadius;
    oval(token.directionArt, 0, 0, badge, badge, piece.locked ? palette.success : palette.cell);
    token.directionArt.strokeColor = color(style.stroke);
    glyph(token.directionArt, piece.locked, edge * tokenStyle.arrowFrame);
    token.node.setScale(1, 1, 1);
    if (highlight) {
      tween(token.node).to(motion.pulse, { scale: new Vec3(motion.pulseScale, motion.pulseScale, 1) }, { easing: 'sineInOut' })
        .to(motion.pulse, { scale: Vec3.ONE }, { easing: 'sineInOut' }).union().repeat(2).start();
    }
  }

  public draw(attempt: Attempt, total: number): void {
    this.input.clear();
    const { level, board } = attempt;
    if (this.level !== level) this.buildGrid(level);
    this.attempt = attempt;
    this.drawCrates(board.obstacles);
    this.drawPartnerships(level, board);
    for (const piece of board.pieces) {
      const token = this.tokens.get(piece.id);
      if (!token) continue;
      Tween.stopAllByTarget(token.node);
      token.node.setPosition(this.center(piece.x, piece.y));
      token.node.setScale(1, 1, 1);
      this.paintToken(token, piece, level.difficulty.highlight === piece.id && board.steps === 0);
      const caged = isCaged(level, board, piece.id);
      this.drawCage(token.cage, caged);
      const marker = token.skillBadge.node.parent;
      if (marker) marker.active = !caged && this.cell >= layout.detailedCell && canUseSkill(level, piece);
      if (marker?.active) {
        token.skillBadge.color = color(move(level, board, piece.id + SKILL_SUFFIX).status === 'moved' ?
          palette.skill : palette.skillOff);
      }
    }
    this.syncIdle(board.pieces);
    this.progress.string = '第 ' + (attempt.index + 1) + ' / ' + total + ' 关';
    this.tutorialBadge.active = level.difficulty.isTutorial === true;
    const locked = board.pieces.filter(piece => piece.locked).length;
    this.lights.string = '已归家 ' + locked + ' / ' + level.targets.length;
    const rail = (attempt.index + (board.won ? 1 : 0.24)) / total;
    if (rail !== this.lastRail) {
      this.lastRail = rail;
      this.meter.clear();
      const { boardW, railHeight } = layout;
      box(this.meter, -boardW / 2, -railHeight / 2, boardW, railHeight, radius.dot, palette.shadow);
      box(this.meter, -boardW / 2, -railHeight / 2, boardW * rail, railHeight, radius.dot, palette.primary);
    }
    const { limit, guide } = level.difficulty;
    this.steps.string = limit === undefined ? board.steps + ' 步' :
      '已用 ' + board.steps + ' 步  ·  剩余 ' + Math.max(0, limit - board.steps) + ' 步';
    if ((level.partnerships?.length || level.difficulty.isTutorial || level.difficulty.campaign ||
        level.difficulty.chapter?.phase === 'integration') &&
        board.steps === 0 && guide) this.message(guide);
    else if (level.floors.length === 0 && !level.difficulty.skills?.length) this.message(guide ?? '送小动物回自己的家');
    else this.hideMessage();
    this.terrainButton.node.active = level.floors.length > 0;
    this.zoomButton.node.active = Math.max(level.width, level.height) > THEME.boardCamera.threshold;
    for (const skill of ['jump', 'break'] as const) {
      const button = this.skillButtons[skill];
      button.node.active = level.difficulty.skills?.some(item => item === skill) === true;
      if (button.node.active) button.setIconState(this.skillReady(skill));
    }
    this.positionHeader();
    this.hintButton.node.active = !board.won;
    this.setHintEnabled(!board.won);
    this.nextButton.node.active = false;
    this.resetButton.node.setPosition(-layout.actionOffset, this.actionY, 0);
    this.resetButton.text.string = '重新开始';
  }

  public skillReady(skill: Skill): boolean {
    if (!this.attempt) return false;
    const { level, board } = this.attempt;
    return board.pieces.some(piece => piece.kind === (skill === 'jump' ? 'a' : 'b') &&
      move(level, board, piece.id + SKILL_SUFFIX).status === 'moved');
  }

  public markSwitch(at: Point): void {
    const p = this.center(at.x, at.y);
    this.skillArt.clear();
    this.skillArt.strokeColor = color(terrain.gate.accent);
    this.skillArt.lineWidth = THEME.skills.line;
    this.skillArt.circle(p.x, p.y, this.cell * 0.37);
    this.skillArt.stroke();
  }

  private drawPartnerships(level: Level, board: Board): void {
    this.links.clear();
    const { gate } = terrain;
    for (const [id, view] of this.floorViews) {
      const count = board.remaining[id];
      const rule = level.partnerships?.find(item => item.type === 'plate' && item.floor === id);
      const visible = count > 0;
      if (view.markers) view.markers.active = visible;
      const wasVisible = view.node.active;
      const endOpacity = rule && !isPressed(board, rule) ? gate.dim : 255;
      view.badge.string = String(count);
      Tween.stopAllByTarget(view.opacity);
      if (!visible && wasVisible) {
        tween(view.opacity).to(gate.fade, { opacity: 0 }, { easing: 'sineOut' })
          .call(() => { view.node.active = false; }).start();
      } else {
        view.node.active = visible;
        view.opacity.opacity = endOpacity;
      }
    }
    for (const rule of level.partnerships ?? []) {
      const p = this.center(rule.x, rule.y);
      const half = this.cell * 0.26;
      const on = rule.type === 'cage' ? board.opened.indexOf(rule.opens) >= 0 : isPressed(board, rule);
      const fill = on ? gate.open : gate.closed;
      if (rule.type === 'plate') {
        box(this.links, p.x - half, p.y - half * 0.64, half * 2, half * 1.28, radius.dot, fill);
        box(this.links, p.x - half * 0.8, p.y - half * 0.38, half * 1.6, half * 0.76, radius.dot, palette.card);
      } else {
        oval(this.links, p.x, p.y, half * 1.28, half * 1.28, gate.wash);
        box(this.links, p.x - half * 0.73, p.y - half * 0.82, half * 1.46, half * 1.55, radius.dot, fill);
        oval(this.links, p.x, p.y, half * 0.42, half * 0.5, gate.lock);
      }
    }
  }

  private drawCage(g: Graphics, locked: boolean): void {
    drawCage(g, locked, this.cell);
  }

  public markHint(id: string, pieces: readonly Piece[]): void {
    for (const piece of pieces) {
      const token = this.tokens.get(piece.id);
      if (token) this.paintToken(token, piece, id === piece.id);
    }
  }

  public slide({ from, to, effect, skill, broken, entered, board, opened }: Extract<Move, { status: 'moved' }>,
               onFloor: () => void, done: () => void): void {
    const token = this.tokens.get(from.id);
    if (!token) { done(); return; }
    token.idle.setMoving(true);
    Tween.stopAllByTarget(token.node);
    token.node.setScale(1, 1, 1);
    const destination = this.center(to.x, to.y);
    const animation = tween(token.node);
    if (skill === 'jump' && entered) {
      const start = this.center(from.x, from.y);
      const end = this.center(entered.x, entered.y);
      const arc = new Vec3((start.x + end.x) / 2, (start.y + end.y) / 2 + this.cell * THEME.skills.jumpHeight);
      animation.to(THEME.skills.jumpTime, { position: arc }, { easing: 'sineOut' })
        .to(THEME.skills.jumpTime, { position: end }, { easing: 'sineIn' });
    } else if (skill === 'break' && broken) {
      const point = this.center(broken.x, broken.y);
      this.drawCrates(board.obstacles);
      this.skillArt.strokeColor = color(palette.crateGrain);
      this.skillArt.lineWidth = THEME.skills.line;
      for (let index = 0; index < 6; index++) {
        const angle = index * Math.PI / 3;
        const x = Math.cos(angle) * this.cell;
        const y = Math.sin(angle) * this.cell;
        this.skillArt.moveTo(point.x + x * 0.15, point.y + y * 0.15);
        this.skillArt.lineTo(point.x + x * 0.37, point.y + y * 0.37);
      }
      this.skillArt.stroke();
      animation.delay(THEME.skills.breakTime).call(() => this.skillArt.clear());
    } else if (!effect) {
      animation.to(motion.slide, { position: destination }, { easing: 'quadOut' });
    }
    if (effect) {
      const { floor, redirected } = effect;
      if (skill !== 'jump') animation.to(motion.floorEntry, { position: this.center(floor.x, floor.y) }, { easing: 'quadOut' });
      animation.call(onFloor);
      if (floor.type === 'turn') {
        animation.call(() => {
          tween(token.directionNode).to(motion.turn, { angle: token.directionNode.angle - floor.degrees },
            { easing: 'sineInOut' }).start();
        }).delay(motion.turn);
      } else if (floor.type === 'portal' && redirected) {
        const scale = motion.portalScale;
        animation.to(motion.floorPulse, { scale: new Vec3(scale, scale, 1) })
          .set({ position: destination }).to(motion.floorPulse, { scale: Vec3.ONE });
      } else if (redirected) {
        animation.to(motion.floorExit, { position: destination }, { easing: 'sineOut' });
      } else {
        const scale = motion.floorSquash;
        animation.to(motion.floorPulse, { scale: new Vec3(scale, scale, 1) })
          .to(motion.floorPulse, { scale: Vec3.ONE });
      }
    }
    const cage = opened ? this.tokens.get(opened)?.cage.node : undefined;
    if (cage) {
      animation.call(() => {
        const opacity = cage.getComponent(UIOpacity) ?? cage.addComponent(UIOpacity);
        tween(cage).to(terrain.gate.fade, { angle: terrain.gate.cageAngle }, { easing: 'sineOut' }).start();
        tween(opacity).to(terrain.gate.fade, { opacity: 0 }).start();
      }).delay(terrain.gate.fade);
    }
    animation.call(() => { token.idle.setMoving(false); done(); }).start();
  }

  public showFloor({ floor, redirected }: FloorEffect, animate = false): void {
    if (floor.type === 'turn') this.message('顺时针转 ' + floor.degrees + '° · 下次沿新箭头走', 'success', animate, true);
    else if (!redirected) this.message(terrain[floor.type].label + '出口暂时被挡住', 'warning', animate, true);
    else this.message(terrain[floor.type].label + ' · 已到新落点', 'success', animate, true);
  }

  public result(attempt: Attempt, total: number, best: number | undefined): void {
    const par = attempt.level.difficulty.par;
    const reached = par !== undefined && attempt.board.steps <= par;
    const animate = this.celebrated !== attempt.id;
    this.celebrated = attempt.id;
    this.message(reached ? '全部到家 · 达到参考步数' : '小动物都到家了', 'success', animate);
    if (best !== undefined) this.steps.string += '   ·   最佳 ' + best + ' 步';
    this.showNext(attempt.index + 1 === total ? '从第一关再玩' : '下一关');
    this.resetButton.text.string = '再玩本关';
  }

  public stopMotion(): void {
    this.input.clear();
    if (this.statusTimer !== undefined) this.hideMessage();
    for (const token of this.tokens.values()) {
      Tween.stopAllByTarget(token.node);
      Tween.stopAllByTarget(token.directionNode);
      token.idle.setActive(false);
    }
    Tween.stopAllByTarget(this.statusOpacity);
  }

  public setForeground(foreground: boolean): void {
    this.foreground = foreground;
    if (!foreground) this.stopMotion();
  }

  public reduce(attempt: Attempt): void {
    if (this.reduced) return;
    this.reduced = true;
    this.syncIdle(attempt.board.pieces);
  }

  private syncIdle(pieces: readonly Piece[]): void {
    let moving = 0;
    for (const piece of pieces) {
      const allow = this.foreground && !piece.locked && (!this.reduced || moving < THEME.idle.reducedCount);
      this.tokens.get(piece.id)?.idle.setActive(allow, !this.reduced, !this.reduced);
      if (!piece.locked) moving++;
    }
  }

  public showNext(text: string): void {
    this.nextButton.node.active = true;
    this.resetButton.node.setPosition(-layout.actionOffset, this.actionY, 0);
    this.nextButton.text.string = text;
  }

  private hideMessage(): void {
    if (this.statusTimer !== undefined) clearTimeout(this.statusTimer);
    this.statusTimer = undefined;
    this.statusPanel.active = false;
    this.steps.node.active = true;
  }

  public message(text: string, tone: 'neutral' | 'success' | 'warning' = 'neutral', animate = false,
                 transient = false): void {
    if (this.statusTimer !== undefined) clearTimeout(this.statusTimer);
    this.statusTimer = transient ? setTimeout(() => this.hideMessage(), layout.messageMs) : undefined;
    this.statusPanel.active = true;
    this.steps.node.active = !this.compactStatus;
    this.status.string = text;
    this.statusArt.clear();
    const fill = tone === 'neutral' ? palette.card : palette[tone];
    box(this.statusArt, -layout.messageW / 2, -layout.messageH / 2, layout.messageW, layout.messageH,
      radius.button, fill);
    Tween.stopAllByTarget(this.statusOpacity);
    this.statusOpacity.opacity = animate ? 194 : 255;
    if (animate) tween(this.statusOpacity).to(motion.fade, { opacity: 255 }, { easing: 'sineOut' }).start();
  }
}
