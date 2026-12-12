import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useApp } from './AppContext';
import { DayContext } from './DayContext';
import { parseLocalDate } from '../domain/profile';
import { getStorageNamespace } from '../infrastructure/persistence/snapshotRepository';
import { useToday } from '../shared/ui/useToday';

export function DayProvider({ children }: { children: ReactNode }) {
  const { state } = useApp();
  const { today } = useToday(state.data.settings.timeZone);
  const key = `${getStorageNamespace(location.pathname)}:selected-day`;
  const installation = useRef(state.installationId);
  const [selectedDate, setSelectedDate] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
      if (
        saved?.installationId === state.installationId &&
        typeof saved.date === 'string' &&
        parseLocalDate(saved.date)
      )
        return saved.date as string;
    } catch {
      /* Date navigation still works when session storage is disabled. */
    }
    return today;
  });
  const selectDate = useCallback(
    (date: string) => {
      if (!parseLocalDate(date)) return;
      setSelectedDate(date);
      try {
        sessionStorage.setItem(key, JSON.stringify({ installationId: state.installationId, date }));
      } catch {
        /* No user records are changed by selecting a date. */
      }
    },
    [key, state.installationId],
  );
  useEffect(() => {
    if (installation.current !== state.installationId) {
      installation.current = state.installationId;
      selectDate(today);
    }
  }, [state.installationId, selectDate, today]);
  const value = useMemo(
    () => ({ selectedDate, today, selectDate, goToday: () => selectDate(today) }),
    [selectedDate, today, selectDate],
  );
  return <DayContext.Provider value={value}>{children}</DayContext.Provider>;
}
