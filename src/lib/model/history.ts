export interface HistoryOptions {
  limit?: number;
  /** Checkpoints sharing a key within this window merge into one undo step. */
  mergeWindowMs?: number;
  now?: () => number;
}

export class History<T> {
  #past: T[] = [];
  #future: T[] = [];
  #lastKey: string | null = null;
  #lastAt = 0;
  readonly #limit: number;
  readonly #mergeWindowMs: number;
  readonly #now: () => number;

  constructor(options: HistoryOptions = {}) {
    this.#limit = options.limit ?? 100;
    this.#mergeWindowMs = options.mergeWindowMs ?? 1000;
    this.#now = options.now ?? (() => Date.now());
  }

  get canUndo(): boolean {
    return this.#past.length > 0;
  }

  get canRedo(): boolean {
    return this.#future.length > 0;
  }

  /** Record the state as it was before a change. */
  checkpoint(before: T, key?: string): void {
    const at = this.#now();
    const merge = key !== undefined && key === this.#lastKey && at - this.#lastAt <= this.#mergeWindowMs;
    this.#lastKey = key ?? null;
    this.#lastAt = at;
    this.#future = [];
    if (merge) return;
    this.#past.push(before);
    if (this.#past.length > this.#limit) this.#past.shift();
  }

  undo(current: T): T | null {
    const previous = this.#past.pop();
    if (previous === undefined) return null;
    this.#future.push(current);
    this.#lastKey = null;
    return previous;
  }

  redo(current: T): T | null {
    const next = this.#future.pop();
    if (next === undefined) return null;
    this.#past.push(current);
    this.#lastKey = null;
    return next;
  }

  clear(): void {
    this.#past = [];
    this.#future = [];
    this.#lastKey = null;
  }
}
