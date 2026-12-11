import { Graphics, Node, UIOpacity, tween } from 'cc';
import type { Tween } from 'cc';
import { LOCAL_LIGHT } from '../platform/daylight';
import type { DayPhase } from '../platform/daylight';
import { AnimalIdle } from './animal-idle';
import { drawAnimal, drawEyes, oval } from './forest-art';
import { LANDSCAPE } from './landscape-theme';
import { THEME } from './theme';
import { nodeAt } from './ui-kit';

const { wildlife } = LANDSCAPE;

export class BackgroundAnimals {
  private readonly opacity: UIOpacity;
  private readonly animals: readonly { node: Node; idle: AnimalIdle }[];
  private fade?: Tween<UIOpacity>;

  public constructor(parent: Node, phase: DayPhase) {
    const { width, height } = THEME.screen;
    const group = nodeAt(parent, 'Wildlife (scenery only)', 0, 0, width, height);
    this.opacity = group.addComponent(UIOpacity);
    this.opacity.opacity = wildlife.opacity[phase];
    this.animals = wildlife.animals.map(({ kind, x, y, unit, index, tempo }) => {
      const node = nodeAt(group, 'Background animal', x, y, unit, unit);
      const shadow = wildlife.shadow;
      oval(node.addComponent(Graphics), 0, unit * shadow.y, unit * shadow.w, unit * shadow.h, shadow.color, shadow.alpha);
      const body = nodeAt(node, 'Wildlife body', 0, 0, unit, unit);
      drawAnimal(body.addComponent(Graphics), kind, unit);
      const eyes = nodeAt(body, 'Wildlife eyes', 0, unit * THEME.idle.eyeHeight, unit, unit);
      drawEyes(eyes.addComponent(Graphics), kind, 0, 0, unit);
      return { node, idle: new AnimalIdle(eyes, body, index, tempo) };
    });
  }

  public setPhase(phase: DayPhase): void {
    this.fade?.stop();
    this.fade = tween(this.opacity)
      .to(LOCAL_LIGHT.transitionSeconds, { opacity: wildlife.opacity[phase] }, { easing: 'sineInOut' }).start();
  }

  public setMotion(foreground: boolean, reduced: boolean): void {
    if (foreground) this.fade?.resume();
    else this.fade?.pause();
    this.animals.forEach(({ node, idle }, index) => {
      node.active = !reduced || index === 0;
      idle.setActive(foreground && node.active, !reduced);
    });
  }

  public dispose(): void {
    this.fade?.stop();
    this.animals.forEach(({ idle }) => idle.setActive(false));
  }
}
