import { createContext, useContext } from 'react';
import type { NewsArticle } from '../domain/newsTypes';

export interface NewsContextValue {
  enabled: boolean;
  articles: NewsArticle[];
  fetchedAt: string | null;
  status: 'off' | 'loading' | 'ready' | 'stale' | 'error';
  error: string | null;
  refreshing: boolean;
  fromCache: boolean;
  cacheError: string | null;
  canRefresh: boolean;
  enable(): Promise<void>;
  disable(): void;
  refresh(): Promise<void>;
  clearCache(): void;
}
export const NewsContext = createContext<NewsContextValue | null>(null);
export function useNews(): NewsContextValue {
  const value = useContext(NewsContext);
  if (!value) throw new Error('useNews должен использоваться внутри NewsProvider');
  return value;
}
