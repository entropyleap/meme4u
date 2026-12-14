export interface LimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

const PRUNE_INTERVAL_MS = 10_000;

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Atomic synchronous fixed-window counter.
 * Consuming before any `await` prevents concurrent requests from bypassing quotas.
 */
export class FixedWindowLimiter {
  readonly #buckets = new Map<string, Bucket>();
  readonly #maxEntries: number;
  #lastPrune = 0;

  constructor(maxEntries = 10_000) {
    this.#maxEntries = Math.max(1, maxEntries);
  }

  get size(): number {
    return this.#buckets.size;
  }

  consume(key: string, limit: number, windowMs: number, now = Date.now()): LimitResult {
    const current = this.#buckets.get(key);
    if (!current || current.resetAt <= now) {
      const resetAt = now + windowMs;
      // Delete first so a recycled key moves to the newest position in the Map's insertion order.
      this.#buckets.delete(key);
      this.#makeRoom(now);
      this.#buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }

    if (current.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: current.resetAt,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      };
    }

    current.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - current.count),
      resetAt: current.resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  refund(key: string, now = Date.now()): void {
    const current = this.#buckets.get(key);
    if (!current || current.resetAt <= now) return;
    if (current.count > 0) current.count -= 1;
  }

  /**
   * Keeps the table hard-capped. When full, expired buckets are swept (at most once per PRUNE_INTERVAL_MS, so a
   * flood of new keys cannot force a full scan per request), then the oldest buckets are evicted in O(1) each.
   */
  #makeRoom(now: number): void {
    if (this.#buckets.size < this.#maxEntries) return;
    if (now - this.#lastPrune >= PRUNE_INTERVAL_MS) {
      this.#lastPrune = now;
      for (const [k, v] of this.#buckets) {
        if (v.resetAt <= now) this.#buckets.delete(k);
      }
    }
    while (this.#buckets.size >= this.#maxEntries) {
      const oldest = this.#buckets.keys().next();
      if (oldest.done) return;
      this.#buckets.delete(oldest.value);
    }
  }
}

export class SemaphoreFullError extends Error {
  constructor() {
    super('Too many concurrent AI requests');
    this.name = 'SemaphoreFullError';
  }
}

export class Semaphore {
  #active = 0;
  readonly #max: number;

  constructor(max: number) {
    this.#max = Math.max(1, max);
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    if (this.#active >= this.#max) {
      throw new SemaphoreFullError();
    }
    this.#active += 1;
    try {
      return await fn();
    } finally {
      this.#active -= 1;
    }
  }
}

export function utcDayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function msUntilNextUtcDay(now = Date.now()): number {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(1000, next - now);
}
