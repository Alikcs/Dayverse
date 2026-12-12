export type NewsCategoryId = 'science' | 'technology' | 'space' | 'business' | 'other';
export const NEWS_CATEGORIES: ReadonlyArray<{ id: NewsCategoryId; label: string }> = [
  { id: 'science', label: 'Наука' },
  { id: 'technology', label: 'Технологии' },
  { id: 'space', label: 'Космос' },
  { id: 'business', label: 'Бизнес и индустрия' },
  { id: 'other', label: 'Другое' },
];

export interface NewsArticle {
  id: string;
  providerId: 'snapi';
  providerArticleId: string;
  originalUrl: string;
  canonicalUrl: string;
  title: string;
  description: string;
  publishedAt: string | null;
  sourceName: string;
  categoryIds: NewsCategoryId[];
  classificationVersion: 1;
  fetchedAt: string;
}
export type NewsVote = 'none' | 'like' | 'dislike';
export interface ArticleInteraction {
  articleId: string;
  canonicalUrl: string;
  categoryIdsSnapshot: NewsCategoryId[];
  epoch: number;
  viewed: boolean;
  vote: NewsVote;
  voteUpdatedAt: string;
  bookmarkSignal: boolean;
  updatedAt: string;
}
export interface NewsAction {
  id: string;
  articleId: string;
  epoch: number;
  action: 'view' | 'vote' | 'bookmark';
  previous: boolean | NewsVote;
  value: boolean | NewsVote;
  at: string;
}
export interface NewsPersonalization {
  algorithmVersion: 1;
  classifierVersion: 1;
  adaptationEpoch: number;
  interactions: ArticleInteraction[];
  savedArticles: NewsArticle[];
  articleAliases: Record<string, string>;
  audit: NewsAction[];
  lastRankingAt: string;
}
export interface NewsFeed {
  articles: NewsArticle[];
  aliases: Record<string, string>;
}
