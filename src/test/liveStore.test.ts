import { describe, expect, it, vi } from 'vitest';
import { invalidate, peekLive, prefetchLive, resetLive } from '../lib/liveStore';

describe('liveStore resetLive + invalidate', () => {
  it('clears unmounted entries without crashing and allows fresh reload', async () => {
    let calls = 0;
    const fetcher = vi.fn(async () => ({ count: ++calls }));
    prefetchLive('test:starter', fetcher);
    await new Promise((r) => setTimeout(r, 10));
    expect(peekLive<{ count: number }>('test:starter')).toEqual({ count: 1 });

    resetLive();
    expect(peekLive('test:starter')).toBeUndefined();

    prefetchLive('test:starter', fetcher);
    await new Promise((r) => setTimeout(r, 10));
    expect(peekLive<{ count: number }>('test:starter')).toEqual({ count: 2 });
    invalidate(() => true);
  });
});
