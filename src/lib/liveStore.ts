import { useCallback, useSyncExternalStore } from 'react';

/**
 * A small client cache for API resources.
 *
 * - One in-flight request per key, shared by every component reading it.
 * - Mutations update the cache optimistically (the UI never waits for the
 *   network) and requests that were started before a change are discarded.
 * - Data is re-validated when the app comes back to the foreground, so
 *   entries made on another device show up.
 */

type Fetcher<T> = () => Promise<T>;

interface LiveState<T> {
  data: T | undefined;
  error: Error | undefined;
  /** True once data (cached or fresh) or an error is available. */
  ready: boolean;
}

interface Entry<T> {
  key: string;
  state: LiveState<T>;
  listeners: Set<() => void>;
  fetcher: Fetcher<T>;
  inflight?: Promise<void>;
  fetchedAt: number;
  /** Local changes since the last fetch started. */
  version: number;
  /** Mutations still waiting for the server. */
  pending: number;
  again: boolean;
  gcTimer?: ReturnType<typeof setTimeout>;
}

const KEEP_ALIVE_MS = 5 * 60_000;
const STALE_MS = 30_000;
const EMPTY: LiveState<never> = { data: undefined, error: undefined, ready: false };
const entries = new Map<string, Entry<unknown>>();

function getEntry<T>(key: string, fetcher: Fetcher<T>): Entry<T> {
  let entry = entries.get(key) as Entry<T> | undefined;
  if (!entry) {
    entry = {
      key,
      state: EMPTY,
      listeners: new Set(),
      fetcher,
      fetchedAt: 0,
      version: 0,
      pending: 0,
      again: false,
    };
    entries.set(key, entry as Entry<unknown>);
  }
  return entry;
}

function emit<T>(entry: Entry<T>, state: LiveState<T>) {
  entry.state = state;
  entry.listeners.forEach((l) => l());
}

function load<T>(entry: Entry<T>) {
  if (entry.inflight) {
    entry.again = true;
    return;
  }
  const version = entry.version;
  entry.inflight = entry
    .fetcher()
    .then(
      (data) => {
        if (entry.version === version && entry.pending === 0) {
          emit(entry, { data, error: undefined, ready: true });
        } else {
          entry.again = true; // a local change happened meanwhile – fetch again later
        }
      },
      (error: Error) => {
        console.error('[live]', entry.key, error);
        emit(entry, { ...entry.state, error, ready: true });
      },
    )
    .finally(() => {
      entry.inflight = undefined;
      entry.fetchedAt = Date.now();
      if (entry.again && entry.pending === 0) {
        entry.again = false;
        load(entry);
      }
    });
}

function scheduleGc(entry: Entry<unknown>) {
  clearTimeout(entry.gcTimer);
  entry.gcTimer = setTimeout(() => {
    if (entry.listeners.size === 0 && entry.pending === 0) entries.delete(entry.key);
  }, KEEP_ALIVE_MS);
}

/** Read a resource. Pass `null` as key to disable. */
export function useLive<T>(key: string | null, fetcher: Fetcher<T>): LiveState<T> {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (!key) return () => {};
      const entry = getEntry(key, fetcher);
      clearTimeout(entry.gcTimer);
      entry.listeners.add(onChange);
      if (Date.now() - entry.fetchedAt > STALE_MS) load(entry);
      return () => {
        entry.listeners.delete(onChange);
        if (entry.listeners.size === 0) scheduleGc(entry as Entry<unknown>);
      };
    },
    // `fetcher` is derived from `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const get = () => (key ? ((entries.get(key)?.state as LiveState<T>) ?? EMPTY) : EMPTY);
  return useSyncExternalStore(subscribe, get, get);
}

/** Load a resource in the background (e.g. the neighbouring days). */
export function prefetchLive<T>(key: string, fetcher: Fetcher<T>) {
  const entry = getEntry(key, fetcher);
  if (Date.now() - entry.fetchedAt > STALE_MS) load(entry);
  if (entry.listeners.size === 0) scheduleGc(entry as Entry<unknown>);
}

export function peekLive<T>(key: string): T | undefined {
  return entries.get(key)?.state.data as T | undefined;
}

/** Change cached data locally. Only affects keys that are loaded. */
export function setLive<T>(key: string, update: (data: T) => T) {
  const entry = entries.get(key) as Entry<T> | undefined;
  if (!entry || entry.state.data === undefined) return;
  entry.version++;
  emit(entry, { ...entry.state, data: update(entry.state.data) });
}

/** Apply every matching cached key. */
export function setLiveWhere<T>(match: (key: string) => boolean, update: (data: T, key: string) => T) {
  for (const key of entries.keys()) if (match(key)) setLive<T>(key, (d) => update(d, key));
}

/** Reload matching keys (or mark them stale if nobody is reading them). */
export function invalidate(match: (key: string) => boolean) {
  entries.forEach((entry) => {
    if (!match(entry.key)) return;
    entry.fetchedAt = 0;
    if (entry.listeners.size > 0 && entry.pending === 0) load(entry);
  });
}

/**
 * Run a server request after an optimistic local change. While it is
 * pending, fetches for `keys` can't overwrite the local state; if it fails
 * the keys are reloaded from the server (rolling the change back).
 */
export async function mutate<R>(keys: string[], apply: () => void, request: () => Promise<R>): Promise<R> {
  const touched = keys.map((k) => entries.get(k)).filter(Boolean) as Entry<unknown>[];
  touched.forEach((e) => e.pending++);
  apply();
  try {
    return await request();
  } catch (e) {
    touched.forEach((entry) => (entry.again = true));
    throw e;
  } finally {
    touched.forEach((entry) => {
      entry.pending--;
      if (entry.pending === 0 && entry.again) {
        entry.again = false;
        load(entry);
      }
    });
  }
}

/** Forget cached state, e.g. when a different user signs in or after bulk import. */
export function resetLive() {
  entries.forEach((entry, key) => {
    clearTimeout(entry.gcTimer);
    if (entry.listeners.size === 0) {
      entries.delete(key);
    } else {
      // Keep mounted subscribers attached so a follow-up invalidate() reloads
      // them in place instead of stranding useSyncExternalStore at ready=false.
      entry.fetchedAt = 0;
      entry.inflight = undefined;
      entry.again = false;
      entry.version++;
    }
  });
}

// Refresh what's on screen when the app returns to the foreground or comes back online.
if (typeof window !== 'undefined') {
  const revalidate = () => {
    if (document.visibilityState !== 'visible') return;
    entries.forEach((entry) => {
      if (entry.listeners.size > 0 && Date.now() - entry.fetchedAt > STALE_MS && entry.pending === 0) load(entry);
    });
  };
  document.addEventListener('visibilitychange', revalidate);
  window.addEventListener('online', revalidate);
}
