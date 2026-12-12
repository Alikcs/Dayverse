import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  DailyResult,
  EventDraft,
  HabitDraft,
  Profile,
  Settings,
  Snapshot,
} from '../domain/models';
import { validateEventDraft } from '../domain/calendar';
import { drawDailyTarot, ensureDailyResult, rollDailyDice } from '../domain/daily';
import type { NewsArticle, NewsPersonalization, NewsVote } from '../domain/newsTypes';
import {
  recordNewsViewState,
  registerNewsFeedState,
  resetNewsAdaptationState,
  setNewsBookmarkState,
  setNewsVoteState,
} from '../domain/news';
import {
  normalizeSchedule,
  reviseHabit,
  setHabitCheck,
  validateHabitDraft,
} from '../domain/habits';
import { createSnapshot, validateProfile, validateSettings } from '../domain/snapshot';
import { getToday } from '../domain/profile';
import type { StorageLike } from '../ports/storage';
import { EditorLease } from '../infrastructure/persistence/editorLease';
import { IndexedDbAvatarStore } from '../infrastructure/persistence/avatarStore';
import {
  getStorageNamespace,
  PersistenceError,
  SnapshotRepository,
} from '../infrastructure/persistence/snapshotRepository';
import { validateAvatar } from '../infrastructure/persistence/validateAvatar';
import { AppContext, type AppContextValue } from './AppContext';
const storage: StorageLike = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
};
const leaseMessage =
  'В этом браузере редактирование доступно в одной вкладке. Закройте другую вкладку Dayverse и перечитайте данные.';

function hasWebLocks(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.locks?.request === 'function';
}
function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Не удалось сохранить изменения. Повторите попытку.';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Snapshot>(() => createSnapshot());
  const stateRef = useRef(state);
  const [status, setStatus] = useState<AppContextValue['status']>('loading');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [loadedAvatar, setLoadedAvatar] = useState<{ assetId: string; url: string } | null>(null);
  const avatarUrl =
    loadedAvatar && loadedAvatar.assetId === state.data.profile.avatarAssetId
      ? loadedAvatar.url
      : null;
  const conflictRef = useRef(false);
  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingMutationsRef = useRef(0);
  const mounted = useRef(true);
  const services = useMemo(() => {
    const namespace = getStorageNamespace(window.location.pathname);
    return {
      repository: new SnapshotRepository(storage, namespace),
      assets: new IndexedDbAvatarStore(namespace),
      lease: new EditorLease(storage, namespace, crypto.randomUUID()),
      lockName: `${namespace}:write`,
    };
  }, []);

  const markConflict = useCallback((message: string) => {
    conflictRef.current = true;
    if (mounted.current) {
      setConflict(true);
      setError(message);
    }
  }, []);

  const withWriteLock = useCallback(
    async <T,>(action: () => T | Promise<T>): Promise<T> => {
      if (hasWebLocks())
        return navigator.locks.request(services.lockName, { mode: 'exclusive' }, action);
      if (!services.lease.owns()) throw new PersistenceError(leaseMessage, 'conflict');
      return action();
    },
    [services],
  );

  const reload = useCallback(async () => {
    if (mounted.current) {
      setStatus('loading');
      setError(null);
    }
    conflictRef.current = false;
    if (mounted.current) setConflict(false);
    try {
      const owns = hasWebLocks() || services.lease.acquire();
      const load = () => {
        const existing = services.repository.load();
        if (existing) return existing;
        const initial = createSnapshot();
        return owns ? services.repository.save(initial, null) : initial;
      };
      const next = hasWebLocks() ? await withWriteLock(load) : load();
      stateRef.current = next;
      if (mounted.current) {
        setState(next);
        setStatus('ready');
      }
      if (!owns) markConflict(leaseMessage);
    } catch (failure) {
      if (mounted.current) {
        setError(messageOf(failure));
        setStatus('recovery');
      }
    }
  }, [markConflict, services, withWriteLock]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      if (event.key === services.repository.key || event.key === null) {
        let matches = false;
        try {
          matches = services.repository.matchesSnapshot(stateRef.current);
        } catch {
          /* The conflict message also covers revoked storage access. */
        }
        if (!matches)
          markConflict(
            'Данные изменились в другой вкладке. Перечитайте их перед сохранением. Несохранённые поля пока остаются на экране.',
          );
      }
      if (!hasWebLocks() && event.key === services.lease.key && !services.lease.owns())
        markConflict(leaseMessage);
    };
    const renewLease = () => {
      if (!hasWebLocks()) {
        try {
          if (!services.lease.renew()) markConflict(leaseMessage);
        } catch (failure) {
          if (mounted.current) setError(messageOf(failure));
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') renewLease();
    };
    const onPageHide = () => {
      if (!hasWebLocks()) services.lease.release();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(renewLease, 4_000);
    return () => {
      mounted.current = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
      if (!hasWebLocks()) services.lease.release();
    };
  }, [markConflict, reload, services]);

  useEffect(() => {
    const assetId = state.data.profile.avatarAssetId;
    let active = true;
    let url: string | null = null;
    setLoadedAvatar(null);
    if (assetId) {
      void services.assets
        .get(assetId)
        .then((blob) => {
          if (!active) return;
          if (!blob) {
            setError(
              'Файл аватара не найден. Остальные данные сохранены; выберите изображение заново.',
            );
            return;
          }
          url = URL.createObjectURL(blob);
          setLoadedAvatar({ assetId, url });
        })
        .catch((failure: unknown) => {
          if (active) setError(messageOf(failure));
        });
    }
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [services, state.data.profile.avatarAssetId]);

  const mutate = useCallback(
    (
      recipe: (current: Snapshot) => Promise<Snapshot> | Snapshot,
      allowConflict = false,
      afterCommit?: (committed: Snapshot) => Promise<void> | void,
    ) => {
      pendingMutationsRef.current += 1;
      if (mounted.current) setSaving(true);
      const run = async () => {
        try {
          if (conflictRef.current && !allowConflict)
            throw new PersistenceError(
              'Перечитайте данные, изменённые в другой вкладке, прежде чем сохранять.',
              'conflict',
            );
          if (mounted.current) setError(null);
          await withWriteLock(async () => {
            const current = stateRef.current;
            const next = await recipe(current);
            stateRef.current = next;
            if (mounted.current) setState(next);
            await afterCommit?.(next);
          });
        } catch (failure) {
          if (failure instanceof PersistenceError && failure.code === 'conflict')
            markConflict(failure.message);
          else if (mounted.current) setError(messageOf(failure));
          throw failure;
        } finally {
          pendingMutationsRef.current -= 1;
          if (mounted.current) setSaving(pendingMutationsRef.current > 0);
        }
      };
      const command = mutationQueueRef.current.then(run);
      // One failure must not block later explicit attempts; each command still rejects to its caller.
      mutationQueueRef.current = command.catch(() => undefined);
      return command;
    },
    [markConflict, withWriteLock],
  );

  const saveData = useCallback(
    (current: Snapshot, data: Snapshot['data']): Snapshot =>
      services.repository.save(
        {
          ...current,
          revision: current.revision + 1,
          updatedAt: new Date().toISOString(),
          data,
        },
        current.revision,
      ),
    [services],
  );

  const updateProfile = useCallback(
    async (profile: Profile, avatarFile?: File | null) => {
      let newAssetId: string | null = null;
      let previousAssetId: string | null = null;
      let committed = false;
      try {
        await mutate(async (current) => {
          previousAssetId = current.data.profile.avatarAssetId;
          let nextAssetId = previousAssetId;
          if (avatarFile instanceof File) {
            const blob = await validateAvatar(avatarFile);
            newAssetId = crypto.randomUUID();
            await services.assets.put(newAssetId, blob);
            nextAssetId = newAssetId;
          } else if (avatarFile === null && profile.avatarAssetId === null) nextAssetId = null;
          const validated = validateProfile(
            { ...profile, avatarAssetId: nextAssetId },
            current.data.settings.timeZone,
          );
          const next = saveData(current, { ...current.data, profile: validated });
          committed = true;
          return next;
        });
      } finally {
        const obsolete = committed ? previousAssetId : newAssetId;
        if (obsolete && (!committed || obsolete !== stateRef.current.data.profile.avatarAssetId)) {
          void services.assets.remove(obsolete).catch(() => {
            /* An unused immutable asset is safe; reset clears the store. */
          });
        }
      }
    },
    [mutate, saveData, services],
  );

  const updateSettings = useCallback(
    async (settings: Settings) => {
      await mutate((current) =>
        saveData(current, { ...current.data, settings: validateSettings(settings) }),
      );
    },
    [mutate, saveData],
  );

  const dismissWelcome = useCallback(async () => {
    await mutate((current) =>
      current.data.onboardingDismissed
        ? current
        : saveData(current, { ...current.data, onboardingDismissed: true }),
    );
  }, [mutate, saveData]);

  const saveEvent = useCallback(
    async (draft: EventDraft, id?: string) => {
      await mutate((current) => {
        const validated = validateEventDraft(draft);
        const existing = id ? current.data.events.find((event) => event.id === id) : undefined;
        if (id && !existing) throw new Error('Событие не найдено. Перечитайте данные.');
        const now = new Date().toISOString();
        const event = {
          ...validated,
          id: existing?.id ?? crypto.randomUUID(),
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        return saveData(current, {
          ...current.data,
          events: existing
            ? current.data.events.map((item) => (item.id === id ? event : item))
            : [...current.data.events, event],
        });
      });
    },
    [mutate, saveData],
  );

  const deleteEvent = useCallback(
    async (id: string) => {
      await mutate((current) => {
        if (!current.data.events.some((event) => event.id === id))
          throw new Error('Событие не найдено. Перечитайте данные.');
        return saveData(current, {
          ...current.data,
          events: current.data.events.filter((event) => event.id !== id),
        });
      });
    },
    [mutate, saveData],
  );

  const saveHabit = useCallback(
    async (draft: HabitDraft, id?: string) => {
      await mutate((current) => {
        const valid = validateHabitDraft(draft);
        const existing = id ? current.data.habits.find((habit) => habit.id === id) : undefined;
        if (id && !existing) throw new Error('Привычка не найдена. Перечитайте данные.');
        const now = new Date().toISOString();
        const habit = existing
          ? reviseHabit(
              existing,
              valid,
              getToday(current.data.settings.timeZone),
              now,
              current.data.habitChecks,
            )
          : {
              id: crypto.randomUUID(),
              title: valid.title,
              description: valid.description,
              color: valid.color,
              startDate: valid.startDate,
              scheduleVersions: [
                { effectiveFrom: valid.startDate, schedule: normalizeSchedule(valid.schedule) },
              ],
              createdAt: now,
              updatedAt: now,
            };
        return saveData(current, {
          ...current.data,
          habits: existing
            ? current.data.habits.map((item) => (item.id === id ? habit : item))
            : [...current.data.habits, habit],
        });
      });
    },
    [mutate, saveData],
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      await mutate((current) => {
        if (!current.data.habits.some((habit) => habit.id === id))
          throw new Error('Привычка не найдена. Перечитайте данные.');
        return saveData(current, {
          ...current.data,
          habits: current.data.habits.filter((habit) => habit.id !== id),
          habitChecks: current.data.habitChecks.filter((check) => check.habitId !== id),
        });
      });
    },
    [mutate, saveData],
  );

  const setHabitCompletion = useCallback(
    async (habitId: string, date: string, completed: boolean) => {
      await mutate((current) => {
        const habit = current.data.habits.find((item) => item.id === habitId);
        if (!habit) throw new Error('Привычка не найдена. Перечитайте данные.');
        const checks = setHabitCheck(
          habit,
          current.data.habitChecks,
          date,
          completed,
          getToday(current.data.settings.timeZone),
          new Date().toISOString(),
          current.data.settings.timeZone,
        );
        return checks === current.data.habitChecks
          ? current
          : saveData(current, { ...current.data, habitChecks: checks });
      });
    },
    [mutate, saveData],
  );

  const saveDailyResult = useCallback(
    (current: Snapshot, result: DailyResult): Snapshot => {
      const previous = current.data.dailyResults.find((item) => item.date === result.date);
      if (previous === result) return current;
      return saveData(current, {
        ...current.data,
        dailyResults: previous
          ? current.data.dailyResults.map((item) => (item.date === result.date ? result : item))
          : [...current.data.dailyResults, result],
      });
    },
    [saveData],
  );

  const ensureDaily = useCallback(
    async (date: string, signId?: string | null) => {
      await mutate((current) =>
        saveDailyResult(
          current,
          ensureDailyResult(
            current.data.dailyResults.find((item) => item.date === date),
            date,
            current.installationId,
            signId,
          ),
        ),
      );
    },
    [mutate, saveDailyResult],
  );

  const drawTarot = useCallback(
    async (date: string) => {
      await mutate((current) => {
        const result = ensureDailyResult(
          current.data.dailyResults.find((item) => item.date === date),
          date,
          current.installationId,
        );
        if (result.tarot) return current;
        const randomUnit = crypto.getRandomValues(new Uint32Array(1))[0] / 0x1_0000_0000;
        return saveDailyResult(
          current,
          drawDailyTarot(result, randomUnit, new Date().toISOString()),
        );
      });
    },
    [mutate, saveDailyResult],
  );

  const rollDice = useCallback(
    async (date: string) => {
      await mutate((current) => {
        const result = ensureDailyResult(
          current.data.dailyResults.find((item) => item.date === date),
          date,
          current.installationId,
        );
        const randomUnit = crypto.getRandomValues(new Uint32Array(1))[0] / 0x1_0000_0000;
        return saveDailyResult(
          current,
          rollDailyDice(result, randomUnit, new Date().toISOString()),
        );
      });
    },
    [mutate, saveDailyResult],
  );

  const saveNewsState = useCallback(
    (current: Snapshot, newsState: NewsPersonalization): Snapshot =>
      newsState === current.data.newsState
        ? current
        : saveData(current, { ...current.data, newsState }),
    [saveData],
  );

  const registerNewsFeed = useCallback(
    async (articles: NewsArticle[], aliases: Record<string, string>, rankingAt: string) => {
      await mutate((current) =>
        saveNewsState(
          current,
          registerNewsFeedState(current.data.newsState, articles, aliases, rankingAt),
        ),
      );
    },
    [mutate, saveNewsState],
  );

  const recordNewsView = useCallback(
    async (article: NewsArticle) => {
      await mutate((current) =>
        saveNewsState(
          current,
          recordNewsViewState(
            current.data.newsState,
            article,
            new Date().toISOString(),
            crypto.randomUUID(),
          ),
        ),
      );
    },
    [mutate, saveNewsState],
  );

  const setNewsVote = useCallback(
    async (article: NewsArticle | string, vote: NewsVote) => {
      await mutate((current) =>
        saveNewsState(
          current,
          setNewsVoteState(
            current.data.newsState,
            article,
            vote,
            new Date().toISOString(),
            crypto.randomUUID(),
          ),
        ),
      );
    },
    [mutate, saveNewsState],
  );

  const setNewsBookmark = useCallback(
    async (article: NewsArticle, saved: boolean) => {
      await mutate((current) =>
        saveNewsState(
          current,
          setNewsBookmarkState(
            current.data.newsState,
            article,
            saved,
            new Date().toISOString(),
            crypto.randomUUID(),
          ),
        ),
      );
    },
    [mutate, saveNewsState],
  );

  const resetNewsAdaptation = useCallback(async () => {
    await mutate((current) =>
      saveNewsState(current, resetNewsAdaptationState(current.data.newsState)),
    );
  }, [mutate, saveNewsState]);

  const reset = useCallback(async () => {
    await mutate(
      () => {
        const next = services.repository.replaceForReset(createSnapshot());
        conflictRef.current = false;
        if (mounted.current) {
          setConflict(false);
          setStatus('ready');
        }
        return next;
      },
      true,
      async () => {
        try {
          if (globalThis.indexedDB) await services.assets.clear();
        } catch {
          throw new Error(
            'Записи сброшены, но не удалось удалить старые файлы аватаров. Повторите сброс, чтобы очистить изображения.',
          );
        }
      },
    );
  }, [mutate, services]);

  const exportSnapshot = useCallback(() => {
    try {
      const raw = services.repository.readRaw() ?? JSON.stringify(stateRef.current, null, 2);
      const url = URL.createObjectURL(new Blob([raw], { type: 'application/json;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `dayverse-${getToday(stateRef.current.data.settings.timeZone)}-local-state.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch (failure) {
      setError(messageOf(failure));
    }
  }, [services]);

  const clearError = useCallback(() => setError(null), []);
  const value = useMemo(
    () => ({
      state,
      status,
      error,
      saving,
      conflict,
      updateProfile,
      updateSettings,
      dismissWelcome,
      saveEvent,
      deleteEvent,
      saveHabit,
      deleteHabit,
      setHabitCompletion,
      ensureDaily,
      drawTarot,
      rollDice,
      registerNewsFeed,
      recordNewsView,
      setNewsVote,
      setNewsBookmark,
      resetNewsAdaptation,
      reset,
      reload,
      exportSnapshot,
      clearError,
      avatarUrl,
    }),
    [
      state,
      status,
      error,
      saving,
      conflict,
      updateProfile,
      updateSettings,
      dismissWelcome,
      saveEvent,
      deleteEvent,
      saveHabit,
      deleteHabit,
      setHabitCompletion,
      ensureDaily,
      drawTarot,
      rollDice,
      registerNewsFeed,
      recordNewsView,
      setNewsVote,
      setNewsBookmark,
      resetNewsAdaptation,
      reset,
      reload,
      exportSnapshot,
      clearError,
      avatarUrl,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
