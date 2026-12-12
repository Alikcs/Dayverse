import { createContext, useContext } from 'react';

export interface DayContextValue {
  selectedDate: string;
  today: string;
  selectDate(date: string): void;
  goToday(): void;
}

export const DayContext = createContext<DayContextValue | null>(null);
export function useDay(): DayContextValue {
  const value = useContext(DayContext);
  if (!value) throw new Error('useDay должен использоваться внутри DayProvider');
  return value;
}
