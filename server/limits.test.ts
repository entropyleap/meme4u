import { describe, expect, it } from 'vitest';
import { FixedWindowLimiter, msUntilNextUtcDay, Semaphore, SemaphoreFullError, utcDayKey } from './limits.js';

const MIN = 60_000;

describe('FixedWindowLimiter', () => {
  it('allows up to the limit per window, then blocks until the window resets', () => {
    const l = new FixedWindowLimiter();
    expect(l.consume('a', 2, MIN, 1000)).toMatchObject({ allowed: true, remaining: 1 });
    expect(l.consume('a', 2, MIN, 1001)).toMatchObject({ allowed: true, remaining: 0 });
    const blocked = l.consume('a', 2, MIN, 1002);
    expect(blocked).toMatchObject({ allowed: false, remaining: 0, resetAt: 1000 + MIN });
    expect(blocked.retryAfterSeconds).toBe(60);
    expect(l.consume('b', 2, MIN, 1002).allowed).toBe(true);
    expect(l.consume('a', 2, MIN, 1000 + MIN).allowed).toBe(true);
  });

  it('refund gives one request back, never below zero and never after the window ended', () => {
    const l = new FixedWindowLimiter();
    l.consume('a', 1, MIN, 0);
    l.refund('a', 1);
    expect(l.consume('a', 1, MIN, 2).allowed).toBe(true);
    l.refund('a', MIN + 10);
    expect(l.consume('a', 1, MIN, 3).allowed).toBe(false);
    l.refund('missing');
  });

  it('never holds more than maxEntries buckets, however many distinct live keys arrive', () => {
    const l = new FixedWindowLimiter(100);
    for (let i = 0; i < 5000; i += 1) {
      expect(l.consume('ip' + i, 5, 24 * 60 * MIN, i).allowed).toBe(true);
      expect(l.size).toBeLessThanOrEqual(100);
    }
    expect(l.size).toBe(100);
  });

  it('evicts the oldest bucket first and keeps recent ones counting', () => {
    const l = new FixedWindowLimiter(3);
    for (const k of ['a', 'b', 'c']) l.consume(k, 1, MIN, 0);
    l.consume('d', 1, MIN, 1);
    expect(l.consume('c', 1, MIN, 2).allowed).toBe(false);
    expect(l.consume('d', 1, MIN, 2).allowed).toBe(false);
    expect(l.consume('a', 1, MIN, 2).allowed).toBe(true);
  });

  it('prefers dropping expired buckets over live ones when full', () => {
    const l = new FixedWindowLimiter(3);
    l.consume('old-live', 1, 24 * 60 * MIN, 0);
    l.consume('short1', 1, 1000, 0);
    l.consume('short2', 1, 1000, 0);
    l.consume('new', 1, MIN, 20_000);
    expect(l.size).toBe(2);
    expect(l.consume('old-live', 1, 24 * 60 * MIN, 20_001).allowed).toBe(false);
  });

  it('does not scan the whole table for every new key once it is full', () => {
    const l = new FixedWindowLimiter(20_000);
    for (let i = 0; i < 20_000; i += 1) l.consume('k' + i, 1, 1000, 0);
    const start = performance.now();
    for (let i = 0; i < 20_000; i += 1) l.consume('n' + i, 1, MIN, 5000 + i);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(l.size).toBeLessThanOrEqual(20_000);
  });
});

describe('Semaphore', () => {
  it('rejects work beyond its concurrency and frees the slot afterwards, even on failure', async () => {
    const s = new Semaphore(1);
    let release!: () => void;
    const first = s.run(() => new Promise<void>((resolve) => (release = resolve)));
    await expect(s.run(async () => 1)).rejects.toBeInstanceOf(SemaphoreFullError);
    release();
    await first;
    await expect(s.run(async () => 2)).resolves.toBe(2);
    await expect(s.run(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    await expect(s.run(async () => 3)).resolves.toBe(3);
  });
});

describe('UTC day helpers', () => {
  it('keys by UTC day and counts down to the next UTC midnight', () => {
    const t = Date.UTC(2026, 11, 14, 23, 59, 0);
    expect(utcDayKey(t)).toBe('2026-12-14');
    expect(msUntilNextUtcDay(t)).toBe(60_000);
    expect(utcDayKey(t + 60_000)).toBe('2026-12-15');
  });
});
