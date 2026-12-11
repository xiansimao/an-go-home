import type { EventTouch } from 'cc';
import { canUseSkill, isCaged, SKILL_SUFFIX } from '../core/board';
import type { Attempt } from '../core/progress';
import { THEME } from './theme';

interface InputView {
  attempt(): Attempt | undefined;
  previewTap(id: string): void;
  previewSkill(id: string): void;
  clearPreview(restore: boolean): void;
  submit(id: string): void;
}

interface Press {
  pointer: number;
  id: string;
  x: number;
  y: number;
  started: number;
  skill: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

export class BoardInput {
  private press?: Press;

  constructor(private readonly view: InputView) {}

  owns(event: EventTouch): boolean {
    return (event.getID() ?? -1) === this.press?.pointer;
  }

  start(id: string, event: EventTouch): void {
    const attempt = this.view.attempt();
    if (this.press || !attempt) return;
    const { level, board } = attempt;
    const piece = board.pieces.find(item => item.id === id);
    if (!piece || piece.locked) return;
    const { x, y } = event.getUILocation();
    const tracked = this.press = {
      pointer: event.getID() ?? -1, id, x, y, started: Date.now(),
      skill: !isCaged(level, board, id) && canUseSkill(level, piece),
    } as Press;
    this.view.previewTap(id);
    if (tracked.skill) tracked.timer = setTimeout(() => {
      if (this.press === tracked) this.view.previewSkill(id);
    }, THEME.skills.holdMs);
  }

  move(event: EventTouch): void {
    const press = this.press;
    if (!press || !this.owns(event)) return;
    const { x, y } = event.getUILocation();
    if (Math.hypot(x - press.x, y - press.y) > THEME.skills.moveThreshold) this.clear(true);
  }

  end(id: string, event: EventTouch): void {
    const press = this.press;
    if (!press || press.id !== id || !this.owns(event)) return;
    this.move(event);
    if (!this.press) return;
    const held = this.wasHeld(press);
    this.clear(true);
    this.view.submit(held ? id + SKILL_SUFFIX : id);
  }

  clear(restore = false): void {
    const press = this.press;
    if (press?.timer !== undefined) clearTimeout(press.timer);
    this.press = undefined;
    this.view.clearPreview(restore && press !== undefined && this.wasHeld(press));
  }

  private wasHeld(press: Press): boolean {
    return press.skill && Date.now() - press.started >= THEME.skills.holdMs;
  }
}
