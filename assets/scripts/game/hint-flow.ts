import { move, searchBoard, SKILL_SUFFIX } from '../core/board';
import type { SearchResult } from '../core/board';
import type { Attempt } from '../core/progress';
import type { AssistPanel } from './assist-panel';
import type { BoardView } from './board-view';
import { ANIMAL_NAMES, ASSIST_COPY, DIRECTION_NAMES } from './assist-copy';

const HINT_SEARCH_BUDGET = 2800;
const HINT_FRAME_SLICE = 48;

interface HintView {
  ready(): boolean; foreground(): boolean; playing(): boolean;
  attempt(): Attempt; assist(): AssistPanel; screen(): BoardView;
  start(): void; stuck(): void; levelHint(): string;
  schedule(callback: () => void): void; cancel(callback: () => void): void;
}

export class HintFlow {
  private hintWork?: Generator<undefined, SearchResult>;
  private hintedId?: string;
  constructor(private readonly view: HintView) {}

  public requestHint(): void {
    if (!this.view.ready()) return;
    const { level, board, actions } = this.view.attempt();
    this.view.start();
    this.view.screen().setHintEnabled(false);
    this.view.assist().showHint(this.view.levelHint(), () => {
      const id = this.hintedId;
      this.cancelHint();
      this.view.assist().close(() => {
        if (!this.view.playing()) return;
        this.view.screen().setHintEnabled(true);
        if (id) this.view.screen().markHint(id, this.view.attempt().board.pieces);
      });
    });
    const reference = level.difficulty.reference;
    const next = reference?.[actions.length];
    if (next && actions.every((action, index) => action === reference[index]) &&
        move(level, board, next).status === 'moved') {
      this.presentHint(next);
      return;
    }
    this.hintWork = searchBoard(level, board, HINT_SEARCH_BUDGET, HINT_FRAME_SLICE);
    this.view.schedule(this.checkHintSlice);
  }

  private readonly checkHintSlice = (): void => {
    if (!this.view.foreground()) return;
    const result = this.hintWork?.next();
    if (!result?.done) return;
    this.cancelHint();
    if (result.value.status === 'dead') {
      this.view.stuck();
    } else if (result.value.status === 'solved' && result.value.actions[0]) {
      this.presentHint(result.value.actions[0]);
    } else {
      this.view.assist().setHint(this.view.levelHint(), ASSIST_COPY.limited);
    }
  };

  private presentHint(id: string): void {
    const skill = id.endsWith(SKILL_SUFFIX);
    const piece = this.view.attempt().board.pieces.find(item => item.id === (skill ? id.slice(0, -1) : id));
    if (!piece) return;
    this.hintedId = piece.id;
    this.view.assist().setHint('试着' + (skill ? '长按' : '点') + '第 ' + (piece.y + 1) + ' 行、第 ' + (piece.x + 1) + ' 列的' +
      ANIMAL_NAMES[piece.kind] + (skill ? '，看到标记后松手。' : '，让它向' + DIRECTION_NAMES[piece.direction] + '走。'),
      this.view.levelHint());
  }

  public cancelHint(): void {
    this.view.cancel(this.checkHintSlice);
    this.hintWork = undefined;
    this.hintedId = undefined;
  }

}
