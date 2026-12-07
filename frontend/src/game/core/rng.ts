/**
 * FNV-1a 32-bit deterministic string/number hash to unsigned 32-bit integer seed.
 */
export function hashSeed(seed: string | number): number {
  const input = typeof seed === 'number' ? String(seed) : seed;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic Mulberry32 PRNG returning a generator producing [0, 1) floats.
 */
export function mulberry32(seed: string | number): () => number {
  let state = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  if (state === 0) {
    state = 0x6d2b79f5;
  }

  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Ergonomic deterministic PRNG helper with sub-stream forking.
 */
export class SeededRng {
  private readonly rawSeed: string | number;
  private readonly nextFloat: () => number;

  constructor(seed: string | number) {
    this.rawSeed = seed;
    this.nextFloat = mulberry32(seed);
  }

  /** Returns float in [0, 1). */
  next(): number {
    return this.nextFloat();
  }

  /** Returns integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    if (max < min) {
      throw new RangeError(`Invalid int range: [${min}, ${max}]`);
    }
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    return Math.floor(this.next() * (hi - lo + 1)) + lo;
  }

  /** Returns float in [min, max). */
  float(min: number, max: number): number {
    if (max < min) {
      throw new RangeError(`Invalid float range: [${min}, ${max}]`);
    }
    return min + this.next() * (max - min);
  }

  /** Returns true with the given probability in [0, 1]. */
  chance(probability: number): boolean {
    if (probability <= 0) return false;
    if (probability >= 1) return true;
    return this.next() < probability;
  }

  /** Deterministically picks one item from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pick from an empty array.');
    }
    return items[Math.floor(this.next() * items.length)]!;
  }

  /** Returns a new Fisher-Yates shuffled copy without mutating the input array. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = tmp;
    }
    return copy;
  }

  /** Derives an independent deterministic sub-RNG without advancing parent stream. */
  fork(label: string): SeededRng {
    return new SeededRng(`${String(this.rawSeed)}::${label}`);
  }
}

export interface DailySeedInfo {
  dateKey: string;
  seedString: string;
  seedNumber: number;
}

/**
 * Generates a deterministic UTC daily case seed for Daily Challenge mode.
 */
export function getUtcDailySeed(date: Date = new Date()): DailySeedInfo {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const dateKey = `${year}-${month}-${day}`;
  const seedString = `paradox-daily-${dateKey}`;
  return {
    dateKey,
    seedString,
    seedNumber: hashSeed(seedString),
  };
}
