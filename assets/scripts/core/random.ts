// Deterministic RNG for reproducible tests and identifiers. Boards never depend on it.
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function createId(prefix: string, now = Date.now(), random = Math.random): string {
  return prefix + '-' + now.toString(36) + '-' + Math.floor(random() * 0x100000000).toString(36);
}
