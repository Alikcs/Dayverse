import { newsArticleSchema } from '../../../domain/news';
import type { NewsFeed } from '../../../domain/newsTypes';
import type { StorageLike } from '../../../ports/storage';

export interface NewsCacheEnvelope {
  cacheVersion: 1;
  feed: NewsFeed;
  fetchedAt: string;
  expiresAt: string;
}

const MAX_CACHE_BYTES = 1_000_000;
const SAFE_ID = /^[A-Za-z0-9:._-]{1,160}$/;

function isoDate(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function parseEnvelope(value: unknown): NewsCacheEnvelope | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const envelope = value as NewsCacheEnvelope;
  if (
    envelope.cacheVersion !== 1 ||
    !isoDate(envelope.fetchedAt) ||
    !isoDate(envelope.expiresAt) ||
    envelope.expiresAt < envelope.fetchedAt ||
    !envelope.feed ||
    typeof envelope.feed !== 'object' ||
    !Array.isArray(envelope.feed.articles) ||
    envelope.feed.articles.length > 200 ||
    !envelope.feed.aliases ||
    typeof envelope.feed.aliases !== 'object' ||
    Array.isArray(envelope.feed.aliases)
  )
    return null;
  const articles = [];
  for (const article of envelope.feed.articles) {
    const validated = newsArticleSchema.safeParse(article);
    if (!validated.success) return null;
    articles.push(validated.data);
  }
  const ids = new Set(articles.map((article) => article.id));
  const urls = new Set(articles.map((article) => article.canonicalUrl));
  if (ids.size !== articles.length || urls.size !== articles.length) return null;
  const aliases = Object.entries(envelope.feed.aliases);
  if (
    aliases.length > 1000 ||
    aliases.some(
      ([alias, target]) =>
        !SAFE_ID.test(alias) ||
        typeof target !== 'string' ||
        !SAFE_ID.test(target) ||
        alias === target ||
        ids.has(alias) ||
        !ids.has(target),
    )
  )
    return null;
  return {
    cacheVersion: 1,
    feed: { articles, aliases: Object.fromEntries(aliases) },
    fetchedAt: envelope.fetchedAt,
    expiresAt: envelope.expiresAt,
  };
}

export function readNewsCache(
  storage: StorageLike,
  key: string,
  now: Date,
): NewsCacheEnvelope | null {
  try {
    if (!Number.isFinite(now.getTime())) return null;
    const raw = storage.getItem(key);
    if (!raw || new TextEncoder().encode(raw).byteLength > MAX_CACHE_BYTES) return null;
    // Expired copies remain available for the UI's explicitly labelled offline fallback.
    return parseEnvelope(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeNewsCache(
  storage: StorageLike,
  key: string,
  envelope: NewsCacheEnvelope,
): void {
  const validated = parseEnvelope(envelope);
  if (!validated) throw new Error('Некорректные данные кеша новостей.');
  const raw = JSON.stringify(validated);
  if (new TextEncoder().encode(raw).byteLength > MAX_CACHE_BYTES)
    throw new Error('Кеш новостей превышает допустимый размер.');
  storage.setItem(key, raw);
}
