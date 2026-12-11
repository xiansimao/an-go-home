export interface StoragePort {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export class MemoryStorage implements StoragePort {
  private readonly entries = new Map<string, string>();
  public get(key: string): string | null { return this.entries.get(key) ?? null; }
  public set(key: string, value: string): void { this.entries.set(key, value); }
}

export function readStored(storage: StoragePort, key: string): unknown {
  try {
    const value = storage.get(key);
    return value === null ? undefined : JSON.parse(value);
  } catch {
    return undefined;
  }
}

export function writeStored(storage: StoragePort, key: string, value: object): boolean {
  try {
    storage.set(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
