import { Graphics, Node, Tween, UIOpacity, Vec3, tween } from 'cc';
import type { Label } from 'cc';
import { AnimalIdle } from './animal-idle';
import { ASSIST_COPY } from './assist-copy';
import { drawAnimal, drawEyes, oval } from './forest-art';
import { THEME } from './theme';
import { action, dialog, label, nodeAt } from './ui-kit';
import type { Action } from './ui-kit';

const { assist: layout, size, idle: animalStyle, color: palette } = THEME;

export class AssistPanel {
  private readonly overlay: Node;
  private readonly panel: Node;
  private readonly opacity: UIOpacity;
  private readonly title: Label;
  private readonly lead: Label;
  private readonly detail: Label;
  private readonly left: Action;
  private readonly right: Action;
  private readonly animals: readonly { node: Node; idle: AnimalIdle }[];
  private leftAction?: () => void;
  private rightAction?: () => void;
  private closing = false;
  private foreground = true;
  private reduced = false;
  public kind?: 'hint' | 'stuck' | 'info';

  public constructor(root: Node) {
    const { overlay, panel } = dialog(root, 'Board assistance', layout.width, layout.height);
    this.overlay = overlay;
    this.panel = panel;
    this.opacity = overlay.addComponent(UIOpacity);
    const width = layout.width - layout.inset * 2;
    this.title = label(panel, 'Assist title', '', 0, layout.titleY, width, layout.lineH, size.action);
    this.lead = label(panel, 'Assist lead', '', 0, layout.leadY, width, layout.lineH, size.body);
    this.detail = label(panel, 'Assist detail', '', 0, layout.detailY, width, layout.lineH, size.small, palette.muted);
    this.lead.lineHeight = this.detail.lineHeight = layout.lineGap;
    this.left = action(panel, 'Assist left', '', -layout.buttonX, layout.buttonY, layout.buttonW, layout.buttonH,
      true, () => { if (!this.closing) this.leftAction?.(); }, size.body);
    this.right = action(panel, 'Assist right', '', layout.buttonX, layout.buttonY, layout.buttonW, layout.buttonH,
      false, () => { if (!this.closing) this.rightAction?.(); }, size.body);
    this.animals = (['a', 'b'] as const).map((kind, index) => {
      const unit = layout.animalSize;
      const x = (index - 0.5) * layout.artSpacing;
      const node = nodeAt(panel, 'Comfort animal', x, layout.artY, unit, unit);
      oval(node.addComponent(Graphics), 0, -unit * 0.33, unit * 0.46, unit * 0.10, palette.shadow);
      const body = nodeAt(node, 'Comfort body', 0, 0, unit, unit);
      drawAnimal(body.addComponent(Graphics), kind, unit);
      const eyes = nodeAt(body, 'Comfort eyes', 0, unit * animalStyle.eyeHeight, unit, unit);
      drawEyes(eyes.addComponent(Graphics), kind, 0, 0, unit);
      return { node, idle: new AnimalIdle(eyes, body, index + 1) };
    });
  }

  public showHint(guide: string, close: () => void): void {
    this.show('hint', ASSIST_COPY.hintTitle, guide, ASSIST_COPY.searching, '关闭', close);
  }

  public setHint(primary: string, secondary: string): void {
    if (this.kind !== 'hint') return;
    this.lead.string = primary;
    this.detail.string = secondary;
  }

  public showInfo(title: string, lead: string, detail: string, close: () => void): void {
    this.show('info', title, lead, detail, '关闭', close);
  }

  public showStuck(comfort: string, guide: string, retry: () => void, home: () => void): void {
    this.show('stuck', ASSIST_COPY.stuckTitle, comfort, guide, '重新开始', retry, home);
  }

  private show(kind: 'hint' | 'stuck' | 'info', title: string, lead: string, detail: string, button: string,
               left: () => void, right?: () => void): void {
    const alreadyOpen = this.overlay.active;
    this.kind = kind;
    this.closing = false;
    this.leftAction = left;
    this.rightAction = right;
    this.title.string = title;
    this.lead.string = lead;
    this.detail.string = detail;
    this.left.text.string = button;
    const hint = kind !== 'stuck';
    this.title.node.setPosition(0, hint ? layout.hintPositions.title : layout.titleY, 0);
    this.lead.node.setPosition(0, hint ? layout.hintPositions.lead : layout.leadY, 0);
    this.detail.node.setPosition(0, hint ? layout.hintPositions.detail : layout.detailY, 0);
    this.left.node.setPosition(right ? -layout.buttonX : 0, hint ? layout.hintPositions.button : layout.buttonY, 0);
    this.right.node.active = right !== undefined;
    this.right.text.string = '返回主页';
    this.overlay.active = true;
    this.syncAnimals();
    if (!alreadyOpen) {
      this.opacity.opacity = 0;
      this.panel.setScale(layout.fromScale, layout.fromScale, 1);
      tween(this.opacity).to(layout.open, { opacity: 255 }, { easing: 'sineOut' }).start();
      tween(this.panel).to(layout.open, { scale: Vec3.ONE }, { easing: 'sineOut' }).start();
    }
  }

  public close(after: () => void): void {
    if (this.closing) return;
    this.closing = true;
    this.stopTween();
    tween(this.opacity).to(layout.close, { opacity: 0 }, { easing: 'sineIn' })
      .call(() => { this.hide(); after(); }).start();
  }

  public hide(): void {
    this.stopTween();
    this.kind = undefined;
    this.leftAction = this.rightAction = undefined;
    this.closing = false;
    this.overlay.active = false;
    this.syncAnimals();
  }

  public setForeground(value: boolean): void {
    this.foreground = value;
    this.syncAnimals();
  }

  public reduce(): void {
    this.reduced = true;
    this.syncAnimals();
  }

  private syncAnimals(): void {
    this.animals.forEach(({ node, idle }, i) => {
      node.active = this.kind === 'stuck' && (!this.reduced || i === 0);
      idle.setActive(node.active && this.foreground, !this.reduced);
    });
  }

  private stopTween(): void {
    Tween.stopAllByTarget(this.opacity);
    Tween.stopAllByTarget(this.panel);
  }
}
