import { Graphics, Node } from 'cc';
import { drawHouse, drawRabbit, oval } from './forest-art';
import { GAME_TITLE } from './title';
import { THEME } from './theme';
import { action, dialog, label, nodeAt, outlined, readingPanel } from './ui-kit';
import { makeWordmark } from './nav-art';
import type { Action } from './ui-kit';
import type { Label } from 'cc';

const { home, screen, size, color, confirm, reading } = THEME;

export class HomeView {
  private readonly fresh: Action;
  private readonly resume: Action;
  private readonly settings: Action;
  private readonly status: Label;

  public constructor(root: Node, actions: { newGame(): void; resume(): void; settings(): void }) {
    makeWordmark(root, 0, home.titleY, home.titleW * 0.78, home.titleH, size.title);
    outlined(label(root, 'Subtitle', GAME_TITLE.subtitle, 0, home.subtitleY, home.titleW, home.statusH, size.action, color.muted));
    const art = nodeAt(root, 'Home illustration', 0, home.heroY, screen.width, home.heroSize).addComponent(Graphics);
    const u = home.heroSize;
    oval(art, 0, 0, u * 0.64, u * 0.53, color.halo);
    oval(art, 0, -u * 0.39, u * 0.63, u * 0.10, color.shadow);
    drawHouse(art, 'a', u * 0.17, 0, u * 0.83);
    drawRabbit(art, -u * 0.31, -u * 0.20, u * 0.53);
    this.fresh = action(root, 'New game', '新游戏', 0, home.menuY, home.buttonW, home.buttonH, true, actions.newGame);
    this.resume = action(root, 'Continue game', '继续游戏', 0, home.menuY - home.menuGap,
      home.buttonW, home.buttonH, false, actions.resume);
    this.settings = action(root, 'Settings', '设置', 0, home.menuY - home.menuGap * 2,
      home.buttonW, home.buttonH, false, actions.settings);
    readingPanel(root, 'Save status panel', home.statusY, reading.homeStatusW, reading.lineH);
    this.status = label(root, 'Home status', '', 0, home.statusY, home.statusW, home.statusH, size.small, color.muted);
  }

  public render(savedIndex: number | undefined, busy = false, message?: string): void {
    this.fresh.setEnabled(!busy);
    this.resume.setEnabled(!busy && savedIndex !== undefined);
    this.settings.setEnabled(!busy);
    this.status.string = message ?? (savedIndex === undefined ? '暂无游戏进度' : '存档 · 第 ' + (savedIndex + 1) + ' 关');
  }
}

export class ConfirmView {
  private readonly root: Node;
  private readonly title: Label;
  private readonly message: Label;
  private readonly accept: Action;
  private callback?: () => void;

  public constructor(parent: Node) {
    const { overlay, panel } = dialog(parent, 'Confirmation', confirm.width, confirm.height);
    this.root = overlay;
    this.title = label(panel, 'Confirmation title', '', 0, confirm.titleY, home.statusW, confirm.rowH, size.action);
    this.message = label(panel, 'Confirmation copy', '', 0, confirm.messageY, confirm.width - 28, confirm.rowH, size.small);
    action(panel, 'Cancel', '取消', -confirm.buttonX, confirm.buttonY, confirm.buttonW, confirm.rowH, false, () => this.close());
    this.accept = action(panel, 'Confirm', '', confirm.buttonX, confirm.buttonY, confirm.buttonW, confirm.rowH,
      true, () => {
        const callback = this.callback;
        this.close();
        callback?.();
      });
  }

  public open(title: string, message: string, accept: string, callback: () => void): void {
    this.title.string = title;
    this.message.string = message;
    this.accept.text.string = accept;
    this.callback = callback;
    this.root.active = true;
  }

  public close(): void {
    this.callback = undefined;
    this.root.active = false;
  }
}
