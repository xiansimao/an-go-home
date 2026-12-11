import {
  _decorator, Camera, Canvas, Color, Component, Game, game, Layers, Node, ResolutionPolicy, sys, UITransform, view,
} from 'cc';
import { SKILL_SUFFIX, solve } from '../core/board';
import type { Level, Skill } from '../core/board';
import type { Floor } from '../core/floors';
import { DIRECTIONS as ENTRANCES } from '../core/floors';
import { LEVEL_COUNT } from '../core/level-pack';
import { createCatalog, FIRST_LEVELS } from '../core/levels';
import { ProgressStore } from '../core/progress';
import type { StoragePort } from '../core/storage';
import { AUDIO_STORAGE_KEY, GameAudio } from '../platform/audio';
import { BASELINE } from '../platform/config';
import { EVENTS, LocalTelemetry } from '../platform/telemetry';
import type { Fields } from '../platform/telemetry';
import { BoardView } from './board-view';
import { THEME } from './theme';
import { ForestBackdrop } from './forest-backdrop';
import { AudioPanel } from './audio-panel';
import { createSceneAudio } from './audio-output';
import type { SceneAudio } from './audio-output';
import { loadOrdinaryBundle } from './ordinary-bundle';
import { ConfirmView, HomeView } from './home-view';
import { DISPLAY_TITLE } from './title';
import { nodeAt } from './ui-kit';
import { LOCAL_LIGHT } from '../platform/daylight';
import { AssistPanel } from './assist-panel';
import { HintFlow } from './hint-flow';
import { ASSIST_COPY, DIRECTION_NAMES, SKILL_INFO, TERRAIN_INFO } from './assist-copy';

const { ccclass } = _decorator;
const FRAME_SAMPLE = 120;
const PACK_TIMEOUT_SECONDS = 5;
const SCRIPT_START = Date.now();
const QUICK_DEAD_BUDGET = 128;

@ccclass('WindowGame')
export class WindowGame extends Component {
  private readonly storage: StoragePort = {
    get: key => sys.localStorage.getItem(key),
    set: (key, value) => sys.localStorage.setItem(key, value),
  };
  private readonly catalog = createCatalog(FIRST_LEVELS, LEVEL_COUNT);
  private progress!: ProgressStore;
  private screen!: BoardView;
  private home!: HomeView;
  private confirm!: ConfirmView;
  private assist!: AssistPanel;
  private homeRoot!: Node;
  private gameRoot!: Node;
  private playing = false;
  private continuePending = false;
  private backdrop?: ForestBackdrop;
  private slowWindows = 0;
  private audio!: GameAudio;
  private audioPanel?: AudioPanel;
  private sceneAudio?: SceneAudio;
  private telemetry!: LocalTelemetry;
  private busy = false;
  private foreground = true;
  private destroyed = false;
  private firstAction = true;
  private readyAt = 0;
  private revision = 0;
  private deadAttempt = '';
  private stuckCount = 0;
  private readonly hints = new HintFlow({
    ready: () => this.playing && !this.busy && !this.assist.kind && !this.terminal,
    foreground: () => this.foreground, playing: () => this.playing,
    attempt: () => this.progress.attempt, assist: () => this.assist, screen: () => this.screen,
    start: () => { this.audio.stopEffects(); this.telemetry.record(EVENTS.hint, this.attemptFields()); },
    stuck: () => this.showStuck(), levelHint: () => this.levelHint(),
    schedule: callback => this.schedule(callback, 0), cancel: callback => this.unschedule(callback),
  });
  private terminal: 'passed' | 'dead' | undefined;
  private loading: Promise<boolean> | undefined;
  private packReady = false;
  private readonly frameTimes: number[] = [];

  protected start(): void {
    const existing = this.savedIndex();
    this.progress = new ProgressStore(this.storage, this.catalog);
    this.telemetry = new LocalTelemetry(this.storage, {
      install_id: this.progress.installId, build_version: BASELINE.buildVersion,
      config_version: BASELINE.configVersion, experiment_arm: BASELINE.arm, entry_source: BASELINE.entry,
      os_family: String(sys.os), device_tier: 'unclassified', platform: String(sys.platform),
    });

    this.telemetry.record(EVENTS.appStart, { launch_kind: 'process', resumed_snapshot: existing !== undefined });
    this.telemetry.record(EVENTS.assignment, {
      daily: BASELINE.features.daily, share: BASELINE.features.share, rewarded: BASELINE.features.rewarded,
    });
    try {
      const canvas = this.makeCanvas();
      this.backdrop = new ForestBackdrop(canvas);
      this.sceneAudio = createSceneAudio(this.node);
      this.audio = new GameAudio(this.storage, this.sceneAudio.output);
      canvas.on(Node.EventType.TOUCH_END, this.onHomeGesture, this, true);
      canvas.on(Node.EventType.MOUSE_DOWN, this.onHomeGesture, this, true);
      const { width, height } = THEME.screen;
      this.homeRoot = nodeAt(canvas, 'Home', 0, 0, width, height);
      this.gameRoot = nodeAt(canvas, 'Gameplay', 0, 0, width, height);
      this.home = new HomeView(this.homeRoot, {
        newGame: () => this.requestNewGame(), resume: () => { void this.continueGame(); },
        settings: () => this.audioPanel?.show(true),
      });
      this.screen = new BoardView(this.gameRoot, {
        tap: id => this.tap(id), advance: () => this.advance(), restart: () => this.restart(),
        hint: () => this.hints.requestHint(),
        skill: skill => this.requestSkillInfo(skill),
        terrain: floor => this.requestTerrainInfo(floor),
        home: () => this.requestHome(),
        feedback: () => {
          this.telemetry.record(EVENTS.feedback, this.attemptFields());
          this.screen.message('开发预览 · 请向测试负责人反馈');
        },
      });
      this.audioPanel = new AudioPanel(canvas, this.audio);
      this.assist = new AssistPanel(canvas);
      this.confirm = new ConfirmView(canvas);
      this.gameRoot.active = false;
      this.home.render(existing);
      if (sys.isBrowser) document.title = DISPLAY_TITLE;
    } catch (error) {
      this.telemetry.record(EVENTS.startupError, { stage: 'home' });
      this.telemetry.flush();
      throw error;
    }
    this.telemetry.record(EVENTS.homeReady, { script_to_home_ms: Date.now() - SCRIPT_START });
    game.on(Game.EVENT_HIDE, this.onHide, this);
    game.on(Game.EVENT_SHOW, this.onShow, this);
    if (sys.isBrowser) {
      window.addEventListener('storage', this.onAudioStorage);
      window.addEventListener('pagehide', this.onPageHide);
      window.addEventListener('pageshow', this.onPageShow);
    }
    this.schedule(this.flushTelemetry, 2);
    view.on('canvas-resize', this.resizeHeader, this);
    this.schedule(() => this.backdrop?.syncTime(), LOCAL_LIGHT.pollSeconds);
  }

  private resizeHeader(): void { this.screen.positionHeader(); }

  private savedIndex(): number | undefined {
    return ProgressStore.savedIndex(this.storage, this.catalog.size);
  }

  private onHomeGesture(): void {
    if (!this.playing) this.audio.interact();
  }

  private requestNewGame(): void {
    if (this.playing || this.continuePending) return;
    if (this.savedIndex() !== undefined) {
      this.confirm.open('开启一段新旅程？', '新游戏会覆盖原存档和历史成绩', '开始新游戏', () => this.startNewGame());
    } else {
      this.startNewGame();
    }
  }

  private startNewGame(): void {
    const entryAt = Date.now();
    const fresh = ProgressStore.newGame(this.storage, this.catalog);
    if (!fresh.save()) {
      this.home.render(this.savedIndex(), false, '无法写入存档，请检查存储后重试');
      return;
    }
    this.openGame(fresh, entryAt);
  }

  private async continueGame(): Promise<void> {
    if (this.playing || this.continuePending) return;
    const index = this.savedIndex();
    if (index === undefined) { this.home.render(undefined); return; }
    const entryAt = Date.now();
    if (!this.catalog.get(index)) {
      this.continuePending = true;
      this.home.render(index, true, '正在打开存档关卡…');
      const ok = await this.ensurePack();
      if (this.destroyed) return;
      this.continuePending = false;
      if (!ok) {
        this.home.render(this.savedIndex(), false, '暂时打不开关卡包，原存档已保留');
        return;
      }
    }
    if (this.savedIndex() === undefined) { this.home.render(undefined); return; }
    this.openGame(new ProgressStore(this.storage, this.catalog), entryAt);
  }

  private openGame(progress: ProgressStore, entryAt: number): void {
    this.progress = progress;
    this.playing = true;
    this.terminal = progress.attempt.board.won ? 'passed' : undefined;
    this.deadAttempt = '';
    this.homeRoot.active = false;
    this.gameRoot.active = true;
    this.screen.setForeground(this.foreground);
    this.refresh();
    this.readyAt = Date.now();
    this.telemetry.record(EVENTS.boardReady, { entry_to_board_ms: this.readyAt - entryAt, ...this.attemptFields() });
    this.noteStart();
    this.scheduleOnce(this.prepareAudio, 0.35);
  }

  private requestHome(): void {
    if (!this.playing) return;
    if (this.progress.attempt.board.won) {
      this.returnHome();
    } else {
      this.confirm.open('返回主页？', '保存当前棋盘，下次可以接着玩', '保存并返回', () => this.returnHome());
    }
  }

  private returnHome(): void {
    if (!this.progress.save()) {
      this.screen.message('存档暂未保存，请稍后重试', 'warning');
      return;
    }
    if (!this.progress.attempt.board.won) {
      this.telemetry.record(EVENTS.levelExit, { ...this.attemptFields(), reason: 'home' });
    }
    this.playing = false;
    this.busy = false;
    this.revision++;
    this.frameTimes.length = 0;
    this.hints.cancelHint();
    this.assist.hide();
    this.audio.endSession();
    this.unschedule(this.prepareAudio);
    this.screen.stopMotion();
    this.gameRoot.active = false;
    this.homeRoot.active = true;
    this.home.render(this.savedIndex());
    this.flushTelemetry();
  }

  private makeCanvas(): Node {
    const { width, height } = THEME.screen;
    view.setDesignResolutionSize(width, height, ResolutionPolicy.SHOW_ALL);
    const canvas = new Node('Game Canvas');
    canvas.layer = Layers.Enum.UI_2D;
    canvas.addComponent(UITransform).setContentSize(width, height);
    canvas.setPosition(width / 2, height / 2, 0);
    this.node.addChild(canvas);

    const cameraHolder = new Node('UI Camera');
    canvas.addChild(cameraHolder);
    cameraHolder.setPosition(0, 0, 1000);
    const camera = cameraHolder.addComponent(Camera);
    camera.projection = Camera.ProjectionType.ORTHO;
    camera.orthoHeight = height / 2;
    camera.visibility = Layers.Enum.UI_2D;
    camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
    camera.clearColor = new Color().fromHEX(THEME.color.haze);
    canvas.addComponent(Canvas).cameraComponent = camera;
    return canvas;
  }

  protected update(deltaTime: number): void {
    if (!this.foreground || !this.backdrop) return;
    this.frameTimes.push(deltaTime * 1000);
    if (this.frameTimes.length < FRAME_SAMPLE) return;
    this.frameTimes.sort((a, b) => a - b);
    const p95 = this.frameTimes[Math.ceil(FRAME_SAMPLE * 0.95) - 1];
    this.slowWindows = p95 > THEME.forest.slowP95 ? this.slowWindows + 1 : 0;
    if (this.slowWindows >= THEME.forest.slowWindows) {
      this.backdrop?.reduce();
      this.screen.reduce(this.progress.attempt);
      this.assist.reduce();
    }
    this.telemetry.record(EVENTS.frameSummary, {
      p95_ms: p95,
      max_ms: this.frameTimes[FRAME_SAMPLE - 1], samples: FRAME_SAMPLE,
      surface: this.playing ? 'board' : 'home',
    });
    this.frameTimes.length = 0;
  }

  protected onEnable(): void {
    if (this.audio) this.onShow();
  }

  protected onDisable(): void {
    if (!this.audio) return;
    this.audio.endSession();
    this.onHide();
  }

  protected onDestroy(): void {
    this.destroyed = true;
    this.backdrop?.dispose();
    this.screen?.stopMotion();
    this.hints.cancelHint();
    this.assist?.hide();
    this.audio?.endSession();
    this.sceneAudio?.dispose();
    if (sys.isBrowser) {
      window.removeEventListener('storage', this.onAudioStorage);
      window.removeEventListener('pagehide', this.onPageHide);
      window.removeEventListener('pageshow', this.onPageShow);
    }
    game.off(Game.EVENT_HIDE, this.onHide, this);
    game.off(Game.EVENT_SHOW, this.onShow, this);
    view.off('canvas-resize', this.resizeHeader, this);
    if (this.telemetry) this.flushTelemetry();
  }

  private ensurePack(): Promise<boolean> {
    if (this.packReady) return Promise.resolve(true);
    if (this.loading) return this.loading;
    this.loading = new Promise<readonly Level[]>((resolve, reject) => {
      const timeout = (): void => reject(new Error('Level bundle timed out'));
      this.scheduleOnce(timeout, PACK_TIMEOUT_SECONDS);
      void loadOrdinaryBundle().then(
        levels => { this.unschedule(timeout); resolve(levels); },
        error => { this.unschedule(timeout); reject(error); },
      );
    }).then(levels => {
      this.catalog.append(levels);
      this.packReady = true;
      return true;
    }).catch(() => {
      this.telemetry.record(EVENTS.packageError, {
        bundle: 'levels-extra', ...(this.playing ? this.attemptFields() : {}),
      });
      return false;
    }).then(ok => {
      this.loading = undefined;
      return ok;
    });
    return this.loading;
  }

  private tap(id: string): void {
    if (!this.playing || this.busy || this.terminal || this.assist.kind) return;
    const result = this.progress.tap(id);
    if (result.status !== 'moved') {
      if (result.status === 'caged') {
        const { level } = this.progress.attempt;
        const cage = level.partnerships?.find(rule => rule.type === 'cage' && rule.opens === id);
        if (cage) this.screen.markSwitch(cage);
        this.screen.message('木笼还锁着 · 让伙伴先踩亮灯笼', 'warning', true, true);
      }
      if (result.status === 'blocked') this.screen.message(id.endsWith(SKILL_SUFFIX) ? '这里暂时用不了技能' :
        '这只小动物暂时走不动', 'warning');
      if (result.status === 'budget') this.screen.message('剩余步数不足，看看还有没有其他走法', 'warning');
      return;
    }
    this.audio.interact();
    const fields = this.attemptFields();
    if (this.firstAction) {
      this.firstAction = false;
      this.telemetry.record(EVENTS.firstValidAction, { ...fields, since_board_ms: Date.now() - this.readyAt });
    }
    this.telemetry.record(EVENTS.turn, fields);
    const dead = !result.board.won && solve(this.progress.attempt.level, result.board, QUICK_DEAD_BUDGET).status === 'dead';
    if (result.board.won) {
      this.finish('passed');
      if (!this.progress.attempt.practice && this.progress.attempt.index + 1 === this.catalog.size) {
        this.audio.stopMusic();
        if (this.progress.markExhausted()) this.telemetry.record(EVENTS.exhausted, fields);
      }
    }
    const cue = dead ? 'failure' : result.to.locked ? 'success' : 'slide';
    if (result.skill) this.audio.play(result.skill);
    else if (!result.effect) this.audio.play(cue);
    this.saveProgress();
    this.busy = true;
    this.screen.setHintEnabled(false);
    const revision = this.revision;
    const { effect } = result;
    this.screen.slide(result, () => {
      if (!effect || revision !== this.revision) return;
      this.audio.play('floor');
      this.screen.showFloor(effect, true);
    }, () => {
      if (revision !== this.revision) return;
      if ((effect || result.skill) && cue !== 'slide') this.audio.play(cue);
      this.refresh(dead);
      if (dead || result.board.won) return;
      if (result.opened || result.plate === 'pressed') {
        this.audio.play('floor');
        this.screen.message(result.opened ? '木笼打开啦 · 伙伴可以出发' : '分岔已打开 · 先送伙伴过去',
          'success', true, true);
      } else if (result.plate === 'released') {
        this.screen.message('伙伴离开压板 · 分岔关上了', 'neutral', true, true);
      } else if (result.spent) {
        this.screen.message('这格地形的次数用完啦', 'neutral', true, true);
      } else if (effect) this.screen.showFloor(effect);
      else if (result.blockedBy && !dead) this.screen.message('停在泥沟前 · 小兔可尝试长按跨沟', 'neutral', false, true);
    });
  }

  private requestSkillInfo(skill: Skill): void {
    const info = SKILL_INFO[skill];
    const condition = this.screen.skillReady(skill) ? '当前有可用动物。' : info.unavailable;
    const effect = skill === 'jump' && this.progress.attempt.level.difficulty.jumpRequiresObstacle ?
      '本关只能跳过前方一格木箱或泥沟。落点须安全，每次用 1 步。' : info.effect;
    this.openInfo(info.title, effect, info.controls + '\n' + condition);
  }

  private requestTerrainInfo(floor?: Floor): void {
    const { level, board } = this.progress.attempt;
    if (floor?.id) {
      if (!board.remaining[floor.id]) return;
      const capacity = '剩余 ' + board.remaining[floor.id] + ' 次 · 所有动物共用';
      const entries: string[] = [];
      if (floor.type === 'fork') {
        for (const direction of ENTRANCES) {
          const exit = floor.exits[direction];
          if (exit) entries.push('向' + DIRECTION_NAMES[direction] + '进入 → ' +
            (exit.to.y + 1) + '行' + (exit.to.x + 1) + '列，朝' + DIRECTION_NAMES[exit.facing]);
        }
      }
      if (floor.type === 'portal') entries.push('出口在第 ' + (floor.to.y + 1) + ' 行、第 ' + (floor.to.x + 1) + ' 列');
      this.openInfo(THEME.terrain[floor.type].label, entries.slice(0, 2).join('\n') || TERRAIN_INFO[floor.type],
        [...entries.slice(2), capacity].join('\n'));
      return;
    }
    const types = new Set(level.floors.map(item => item.type));
    const lines = Array.from(types, type => TERRAIN_INFO[type]);
    const detail = level.partnerships?.length ?
      '灯笼开木笼。伙伴留在木板上时，受控分岔开放。' : this.levelHint();
    this.openInfo('这一关的地形', lines.slice(0, 2).join('\n'), lines.slice(2).join('\n') || detail);
  }

  private openInfo(title: string, lead: string, detail: string): void {
    if (!this.playing || this.busy || this.assist.kind) return;
    this.audio.stopEffects();
    this.screen.setHintEnabled(false);
    this.assist.showInfo(title, lead, detail, () => this.assist.close(() => {
      if (this.playing) this.screen.setHintEnabled(!this.terminal);
    }));
  }

  private levelHint(): string {
    return this.progress.attempt.level.difficulty.hint ?? ASSIST_COPY.fallback;
  }

  private restart(): void {
    if (this.busy) return;
    this.buttonSound();
    this.telemetry.record(EVENTS.retry, this.attemptFields());
    if (!this.progress.attempt.board.won && !this.terminal) this.finish('restart');
    this.progress.restart();
    this.terminal = undefined;
    this.refresh();
    this.noteStart();
  }

  private advance(): void {
    if (this.busy) return;
    const { attempt } = this.progress;
    if (!attempt.board.won) return;
    this.buttonSound();
    if (this.progress.enterMainBoard()) {
      this.saveProgress();
      this.enterLevel();
      return;
    }
    if (attempt.index + 1 === this.catalog.size) {
      this.telemetry.record(EVENTS.nextLevel, { ...this.attemptFields(), replay: true });
      this.progress.replayFromStart();
      this.enterLevel();
      return;
    }
    if (this.catalog.get(attempt.index + 1)) {
      if (attempt.index === 28) {
        this.confirm.open('进入早期关卡', '第 30–70 关来自早期版本，棋盘和节奏会变化。', '继续体验',
          () => this.openNext());
        return;
      }
      this.openNext();
      return;
    }
    this.busy = true;
    this.screen.message('正在打开下一关…');
    const revision = this.revision;
    void this.ensurePack().then(ok => {
      if (this.destroyed || !this.playing || revision !== this.revision) return;
      this.busy = false;
      if (ok) this.openNext();
      else {
        this.screen.message('关卡包暂不可用，可重试或再玩本关');
        this.screen.showNext('重试加载');
      }
    });
  }

  private openNext(): void {
    const previous = this.attemptFields();
    if (!this.progress.advance()) return;
    this.telemetry.record(EVENTS.nextLevel, previous);
    this.enterLevel();
  }

  private enterLevel(): void {
    this.terminal = undefined;
    this.refresh();
    this.noteStart();
  }

  private noteStart(): void {
    const first = this.progress.noteStart(Date.now());
    this.telemetry.record(EVENTS.levelStart, {
      ...this.attemptFields(), first_for_level: first, resumed: this.progress.attempt.actions.length > 0,
    });
    this.saveProgress();
  }

  private buttonSound(): void {
    this.audio.stopEffects();
    this.audio.interact();
    this.audio.play('button');
  }

  private refresh(confirmedDead?: boolean): void {
    this.busy = false;
    this.revision++;
    const { attempt, best } = this.progress;
    this.screen.draw(attempt, this.catalog.size);
    if (attempt.board.won) {
      this.screen.result(attempt, this.catalog.size, best);
      if (attempt.practice) this.screen.showNext('进入正式棋盘');
    } else if (confirmedDead ?? (attempt.board.steps > 0 &&
               solve(attempt.level, attempt.board, QUICK_DEAD_BUDGET).status === 'dead')) {
      this.showStuck();
    }
  }

  private showStuck(): void {
    const { id, index } = this.progress.attempt;
    if (this.deadAttempt !== id) {
      this.deadAttempt = id;
      this.finish('dead');
    }
    this.terminal = 'dead';
    this.screen.setHintEnabled(false);
    if (this.assist.kind === 'stuck') return;
    this.hints.cancelHint();
    this.audio.stopEffects();
    const comfort = ASSIST_COPY.stuck[(index + this.stuckCount++) % ASSIST_COPY.stuck.length];
    this.assist.showStuck(comfort, this.levelHint(),
      () => this.assist.close(() => this.restart()), () => this.requestHome());
  }

  private attemptFields(): Fields {
    const { attempt } = this.progress;
    return { attempt_id: attempt.id, level_id: attempt.level.id, level_version: attempt.level.version,
      mode: attempt.practice ? 'practice' : 'ordinary', step_count: attempt.board.steps };
  }

  private finish(reason: 'passed' | 'dead' | 'restart'): void {
    this.telemetry.record(EVENTS.levelEnd, { ...this.attemptFields(), result: reason });
    if (reason !== 'restart') this.terminal = reason;
  }

  private saveProgress(): void {
    if (this.playing) this.progress.save();
  }

  private flushTelemetry(): void { this.telemetry.flush(); }

  private readonly prepareAudio = (): void => { if (this.playing && this.foreground) this.sceneAudio?.prepare(); };

  private onHide(): void {
    if (!this.foreground) return;
    this.foreground = false;
    this.backdrop?.setForeground(false);
    this.screen?.setForeground(false);
    this.assist?.setForeground(false);
    this.audio.setForeground(false);
    this.frameTimes.length = 0;
    this.telemetry.record(EVENTS.appHide, this.playing ? this.attemptFields() : {});
    if (this.playing && !this.progress.attempt.board.won && !this.terminal) {
      this.telemetry.record(EVENTS.levelExit, { ...this.attemptFields(), reason: 'background' });
    }
    this.saveProgress();
    this.flushTelemetry();
  }

  private readonly onAudioStorage = (event: StorageEvent): void => {
    if (event.key !== AUDIO_STORAGE_KEY) return;
    this.audio.syncStorage();
    this.audioPanel?.render();
  };

  private readonly onPageHide = (): void => {
    this.audio.endSession();
    this.onHide();
  };

  private readonly onPageShow = (): void => this.onShow();

  private onShow(): void {
    if (this.foreground || !this.enabledInHierarchy || (sys.isBrowser && document.hidden)) return;
    this.foreground = true;
    this.backdrop?.setForeground(true);
    this.screen.setForeground(true);
    this.assist.setForeground(true);
    this.audio.setForeground(true);
    this.telemetry.record(EVENTS.appShow, this.playing ? this.attemptFields() : {});
    if (this.playing && !this.loading) this.refresh();
    else if (!this.continuePending && !this.playing) this.home.render(this.savedIndex());
  }
}
