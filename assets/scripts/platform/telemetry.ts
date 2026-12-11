import { createId } from '../core/random';
import { isRecord, readStored, writeStored } from '../core/storage';
import type { StoragePort } from '../core/storage';

export const EVENTS = {
  appStart: 'app_start', homeReady: 'home_ready', boardReady: 'board_ready', firstValidAction: 'first_valid_action',
  turn: 'valid_action', levelStart: 'level_start', levelEnd: 'level_end', levelExit: 'level_exit',
  retry: 'retry', hint: 'hint_open', nextLevel: 'next_level', exhausted: 'content_exhausted',
  appShow: 'app_show', appHide: 'app_hide', assignment: 'experiment_assignment',
  startupError: 'startup_error', packageError: 'package_load_error', feedback: 'feedback_open',
  frameSummary: 'frame_summary',
} as const;

export type EventName = typeof EVENTS[keyof typeof EVENTS];
export type Fields = Readonly<Record<string, string | number | boolean>>;
export type TelemetryEvent = Fields & {
  readonly event_id: string;
  readonly name: EventName;
  readonly timestamp_ms: number;
};

export const EVENT_CACHE = 'window-order.events';
export const EVENT_LIMIT = 256;
const names = Object.keys(EVENTS).map(key => EVENTS[key as keyof typeof EVENTS]);

function validEvent(value: unknown): value is TelemetryEvent {
  if (!isRecord(value)) return false;
  return typeof value.event_id === 'string' && typeof value.name === 'string' &&
    names.some(name => name === value.name) && typeof value.timestamp_ms === 'number' &&
    Number.isFinite(value.timestamp_ms) && Object.keys(value).map(key => value[key]).every(
      field => typeof field === 'string' || typeof field === 'number' || typeof field === 'boolean');
}

export class LocalTelemetry {
  private readonly events = new Map<string, TelemetryEvent>();
  private readonly sessionId = createId('session');
  private sequence = 0;

  public constructor(private readonly storage: StoragePort, private readonly identity: Fields,
                     private readonly sink?: (event: TelemetryEvent) => void) {
    const items = readStored(storage, EVENT_CACHE);
    if (Array.isArray(items)) {
      for (const item of items.slice(-EVENT_LIMIT)) {
        if (validEvent(item)) this.events.set(item.event_id, item);
      }
    }
  }

  public record(name: EventName, fields: Fields = {}): void {
    const event: TelemetryEvent = {
      ...fields, ...this.identity, name, timestamp_ms: Date.now(), session_id: this.sessionId,
      event_id: this.sessionId + '-' + (++this.sequence),
    };
    this.events.set(event.event_id, event);
    if (this.events.size > EVENT_LIMIT) {
      const oldest = this.events.keys().next().value;
      if (oldest !== undefined) this.events.delete(oldest);
    }
    this.sink?.(event);
  }

  public flush(): boolean { return writeStored(this.storage, EVENT_CACHE, Array.from(this.events.values())); }
}
