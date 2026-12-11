import { Node, Tween, Vec3, tween } from 'cc';
import { THEME } from './theme';

const { idle } = THEME;

export class AnimalIdle {
  private blinking?: Tween<Node>;
  private breathing?: Tween<Node>;
  private turning?: Tween<Node>;
  private settling?: Tween<Node>;
  private tiltEnabled = false;
  private moving = false;

  public constructor(private readonly eyes: Node, private readonly body: Node, private readonly index: number,
                     private readonly tempo = 1, private readonly head?: Node) {}

  public setActive(active: boolean, breathe = false, tilt = false): void {
    this.tiltEnabled = active && tilt;
    if (!active) this.moving = false;
    if (!active) {
      this.blinking?.stop();
      this.blinking = undefined;
      this.eyes.setScale(Vec3.ONE);
    } else if (!this.blinking) {
      const delay = (idle.blinkStart + this.index * idle.blinkOffset) * this.tempo;
      const period = (idle.blinkPeriod + this.index % 4 * idle.blinkVariance) * this.tempo;
      const blink = tween<Node>().to(idle.blinkClose, { scale: new Vec3(1, idle.blinkScale, 1) }, { easing: 'sineIn' })
        .to(idle.blinkOpen, { scale: Vec3.ONE }, { easing: 'sineOut' }).delay(period);
      this.blinking = tween(this.eyes).delay(delay).repeatForever(blink).start();
    }
    if (!active || !breathe) {
      this.breathing?.stop();
      this.breathing = undefined;
      this.body.setScale(Vec3.ONE);
    } else if (!this.breathing) {
      const half = (idle.breathPeriod + this.index % 4 * idle.breathVariance) * this.tempo / 2;
      const breath = tween<Node>()
        .to(half, { scale: new Vec3(idle.breathWidth, idle.breathHeight, 1) }, { easing: 'sineInOut' })
        .to(half, { scale: Vec3.ONE }, { easing: 'sineInOut' }).union();
      this.breathing = tween(this.body).delay(this.index * idle.breathOffset * this.tempo).repeatForever(breath).start();
    }
    this.syncHead();
  }

  public setMoving(moving: boolean): void {
    if (this.moving === moving) return;
    this.moving = moving;
    this.syncHead();
  }

  private syncHead(): void {
    const head = this.head;
    if (!head) return;
    if (!this.tiltEnabled || this.moving) {
      this.turning?.stop();
      this.turning = undefined;
      this.settling?.stop();
      this.settling = undefined;
      if (this.moving && this.tiltEnabled) {
        this.settling = tween(head).to(idle.head.moveSettle, { angle: 0 }, { easing: 'sineOut' }).start();
      } else {
        head.angle = 0;
      }
    } else if (!this.turning) {
      this.settling?.stop();
      this.settling = undefined;
      const config = idle.head;
      const variation = this.index % 4;
      const angle = (config.angle + variation * config.angleSpread) * (this.index % 2 === 0 ? 1 : -1);
      const motion = tween<Node>()
        .to(config.first, { angle }, { easing: 'sineInOut' })
        .to(config.sweep, { angle: -angle * config.returnRatio }, { easing: 'sineInOut' })
        .to(config.settle, { angle: 0 }, { easing: 'sineInOut' })
        .delay(config.wait + variation * config.waitSpread);
      this.turning = tween(head).delay(config.start + this.index * config.phase).repeatForever(motion).start();
    }
  }
}
