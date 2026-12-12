import type { NewsArticle } from '../../domain/newsTypes';

export function chronologicalArticles(articles: NewsArticle[]): NewsArticle[] {
  const unique = new Map<string, NewsArticle>();
  for (const article of articles) {
    if (!unique.has(article.canonicalUrl)) unique.set(article.canonicalUrl, article);
  }
  return [...unique.values()].sort((left, right) => {
    const dateOrder =
      (right.publishedAt ? Date.parse(right.publishedAt) : 0) -
      (left.publishedAt ? Date.parse(left.publishedAt) : 0);
    return dateOrder || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
  });
}

export function formatNewsDate(value: string, timeZone: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(value));
}
