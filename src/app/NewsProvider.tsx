import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from './AppContext';
import { NewsContext, type NewsContextValue } from './NewsContext';
import { getStorageNamespace } from '../infrastructure/persistence/snapshotRepository';
import {
  fetchNewsFeed,
  NewsFetchError,
  readNewsCache,
  writeNewsCache,
  type NewsCacheEnvelope,
} from '../infrastructure/integrations/news';
import type { StorageLike } from '../ports/storage';

const CACHE_TTL = 30 * 60_000;
const MAX_CACHE_AGE = 7 * 24 * 60 * 60_000;
const MIN_REFRESH_INTERVAL = 60_000;
const storage: StorageLike = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: (key) => localStorage.removeItem(key),
};
interface FeedView {
  cache: NewsCacheEnvelope | null;
  status: NewsContextValue['status'];
  error: string | null;
  refreshing: boolean;
  fromCache: boolean;
  cacheError: string | null;
}
function readGrant(key: string, installationId: string): boolean {
  try {
    const grant = JSON.parse(storage.getItem(key) ?? 'null');
    return grant?.enabled === true && grant.installationId === installationId;
  } catch {
    return false;
  }
}
function readCache(key: string): NewsCacheEnvelope | null {
  try {
    const cache = readNewsCache(storage, key, new Date());
    if (cache && Date.now() - Date.parse(cache.fetchedAt) > MAX_CACHE_AGE) {
      storage.removeItem(key);
      return null;
    }
    return cache;
  } catch {
    return null;
  }
}

export function NewsProvider({ children }: { children: ReactNode }) {
  const { state, registerNewsFeed } = useApp();
  const namespace = getStorageNamespace(location.pathname);
  const cacheKey = `${namespace}:news-cache`;
  const consentKey = `${namespace}:news-consent`;
  const installation = useRef(state.installationId);
  const [enabled, setEnabled] = useState(() => readGrant(consentKey, state.installationId));
  const enabledRef = useRef(enabled);
  const [view, setView] = useState<FeedView>(() => ({
    cache: readCache(cacheKey),
    status: enabled ? 'loading' : 'off',
    error: null,
    refreshing: false,
    fromCache: true,
    cacheError: null,
  }));
  const viewRef = useRef(view);
  const [nextRefreshAt, setNextRefreshAt] = useState(() =>
    view.cache ? Date.parse(view.cache.fetchedAt) + MIN_REFRESH_INTERVAL : 0,
  );
  const nextRefreshRef = useRef(nextRefreshAt);
  const scheduleRefresh = useCallback((at: number) => {
    nextRefreshRef.current = at;
    setNextRefreshAt(at);
  }, []);
  const [canRefresh, setCanRefresh] = useState(() => Date.now() >= nextRefreshAt);
  const controller = useRef<AbortController | null>(null);
  const flight = useRef<Promise<void> | null>(null);
  const generation = useRef(0);
  const registeredCacheAt = useRef<string | null>(null);
  const updateView = useCallback((patch: Partial<FeedView>) => {
    const next = { ...viewRef.current, ...patch };
    viewRef.current = next;
    setView(next);
  }, []);

  useEffect(() => {
    const delay = Math.max(0, nextRefreshAt - Date.now());
    setCanRefresh(delay === 0);
    if (!delay) return;
    const timer = window.setTimeout(() => setCanRefresh(true), delay);
    return () => window.clearTimeout(timer);
  }, [nextRefreshAt]);

  const load = useCallback(
    async (force: boolean) => {
      if (!enabledRef.current) return;
      if (flight.current) return flight.current;
      const cached = viewRef.current.cache;
      if (!force && cached && Date.parse(cached.expiresAt) > Date.now()) {
        updateView({ status: viewRef.current.error ? 'stale' : 'ready', fromCache: true });
        if (registeredCacheAt.current !== cached.fetchedAt) {
          registeredCacheAt.current = cached.fetchedAt;
          try {
            await registerNewsFeed(cached.feed.articles, cached.feed.aliases, cached.fetchedAt);
          } catch {
            registeredCacheAt.current = null;
            /* The persistence boundary displays its own error. */
          }
        }
        return;
      }
      // The same server cooldown applies to manual, visibility and interval refreshes.
      if (Date.now() < nextRefreshRef.current) return;
      const requestGeneration = generation.current;
      const abort = new AbortController();
      controller.current = abort;
      updateView({
        refreshing: true,
        error: null,
        status: cached?.feed.articles.length ? 'stale' : 'loading',
      });
      const request = (async () => {
        try {
          const feed = await fetchNewsFeed({ signal: abort.signal });
          if (!enabledRef.current || generation.current !== requestGeneration) return;
          const now = new Date();
          const envelope: NewsCacheEnvelope = {
            cacheVersion: 1,
            feed,
            fetchedAt: now.toISOString(),
            expiresAt: new Date(now.getTime() + CACHE_TTL).toISOString(),
          };
          updateView({
            cache: envelope,
            status: 'ready',
            fromCache: false,
            error: null,
            cacheError: null,
          });
          scheduleRefresh(now.getTime() + MIN_REFRESH_INTERVAL);
          try {
            writeNewsCache(storage, cacheKey, envelope);
          } catch {
            updateView({
              cacheError:
                'Новости загружены, но браузер не смог сохранить кеш. Эта подборка доступна только в текущей сессии.',
            });
          }
          try {
            await registerNewsFeed(feed.articles, feed.aliases, envelope.fetchedAt);
            registeredCacheAt.current = envelope.fetchedAt;
          } catch {
            /* Public news remain readable; a failed personal-state write is not reported as an API failure. */
          }
        } catch (reason) {
          if (
            !enabledRef.current ||
            generation.current !== requestGeneration ||
            abort.signal.aborted
          )
            return;
          if (reason instanceof NewsFetchError && reason.retryAt)
            scheduleRefresh(Date.parse(reason.retryAt));
          updateView({
            status: viewRef.current.cache?.feed.articles.length ? 'stale' : 'error',
            error:
              reason instanceof Error
                ? reason.message
                : 'Источник новостей недоступен. Попробуйте позже.',
          });
        } finally {
          if (generation.current === requestGeneration) updateView({ refreshing: false });
          if (controller.current === abort) {
            flight.current = null;
            controller.current = null;
          }
        }
      })();
      flight.current = request;
      return request;
    },
    [cacheKey, registerNewsFeed, updateView, scheduleRefresh],
  );

  const enable = useCallback(async () => {
    try {
      storage.setItem(
        consentKey,
        JSON.stringify({ enabled: true, installationId: state.installationId }),
      );
    } catch {
      updateView({
        error: 'Не удалось сохранить выбор источника в браузере. Новости пока не подключены.',
      });
      return;
    }
    enabledRef.current = true;
    setEnabled(true);
    await load(false);
  }, [consentKey, state.installationId, load, updateView]);
  const disable = useCallback(() => {
    enabledRef.current = false;
    setEnabled(false);
    generation.current++;
    controller.current?.abort();
    flight.current = null;
    try {
      storage.removeItem(consentKey);
    } catch {
      updateView({
        error: 'Источник остановлен в этой вкладке, но браузер не смог сохранить отключение.',
      });
    }
    updateView({ status: 'off', refreshing: false });
  }, [consentKey, updateView]);
  const refresh = useCallback(async () => {
    if (Date.now() < nextRefreshAt) return;
    await load(true);
  }, [load, nextRefreshAt]);
  const clearCache = useCallback(() => {
    generation.current++;
    controller.current?.abort();
    flight.current = null;
    try {
      storage.removeItem(cacheKey);
      registeredCacheAt.current = null;
      updateView({
        cache: null,
        status: enabledRef.current ? 'ready' : 'off',
        fromCache: false,
        error: null,
        refreshing: false,
        cacheError: null,
      });
      scheduleRefresh(0);
    } catch {
      updateView({ cacheError: 'Не удалось удалить кеш из браузера.' });
    }
  }, [cacheKey, updateView, scheduleRefresh]);

  useEffect(() => {
    if (installation.current !== state.installationId) {
      installation.current = state.installationId;
      disable();
      clearCache();
    }
  }, [state.installationId, disable, clearCache]);

  useEffect(() => {
    if (enabled) void load(false);
    const check = () => {
      if (enabledRef.current && document.visibilityState === 'visible') void load(false);
    };
    const syncConsent = (event: StorageEvent) => {
      if (event.key !== consentKey) return;
      const allowed = readGrant(consentKey, installation.current);
      if (!allowed) disable();
      else {
        enabledRef.current = true;
        setEnabled(true);
      }
    };
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('storage', syncConsent);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('storage', syncConsent);
    };
  }, [enabled, load, consentKey, disable]);
  useEffect(
    () => () => {
      generation.current++;
      controller.current?.abort();
      flight.current = null;
    },
    [],
  );

  const value = useMemo<NewsContextValue>(
    () => ({
      enabled,
      articles: view.cache?.feed.articles ?? [],
      fetchedAt: view.cache?.fetchedAt ?? null,
      status: view.status,
      error: view.error,
      refreshing: view.refreshing,
      fromCache: view.fromCache,
      cacheError: view.cacheError,
      canRefresh,
      enable,
      disable,
      refresh,
      clearCache,
    }),
    [enabled, view, canRefresh, enable, disable, refresh, clearCache],
  );
  return <NewsContext.Provider value={value}>{children}</NewsContext.Provider>;
}
