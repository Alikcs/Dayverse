import type { NewsArticle, NewsCategoryId, NewsFeed } from '../../../domain/newsTypes';
import { parseLocalDate } from '../../../domain/profile';

export const NEWS_API_URL =
  'https://api.spaceflightnewsapi.net/v4/articles/?limit=100&ordering=-published_at';
export const NEWS_CLASSIFICATION_VERSION = 1 as const;
export const NEWS_CLASSIFICATION_RULES: ReadonlyArray<{
  categoryId: NewsCategoryId;
  keywords: readonly string[];
}> = [
  {
    categoryId: 'science',
    keywords: [
      'science',
      'scientific',
      'scientist',
      'research',
      'astronomy',
      'astronomer',
      'astrophysics',
      'telescope',
      'discovery',
      'study',
      'experiment',
      'exoplanet',
      'cosmology',
      'spectroscopy',
      'observatory',
      'planetary',
    ],
  },
  {
    categoryId: 'technology',
    keywords: [
      'technology',
      'technologies',
      'spacecraft',
      'rocket',
      'satellite',
      'propulsion',
      'engine',
      'software',
      'hardware',
      'robotics',
      'robot',
      'artificial intelligence',
      'ai',
      'computer',
      'semiconductor',
      'reusable',
    ],
  },
  {
    categoryId: 'business',
    keywords: [
      'company',
      'companies',
      'business',
      'contract',
      'commercial',
      'investor',
      'investment',
      'funding',
      'market',
      'revenue',
      'acquisition',
      'million',
      'billion',
      'startup',
      'ipo',
      'shareholder',
      'share price',
      'stock market',
      'industry',
    ],
  },
];

export type NewsFetchErrorCode =
  'network' | 'timeout' | 'aborted' | 'rate-limit' | 'http' | 'invalid-response';

export class NewsFetchError extends Error {
  readonly status?: number;
  readonly retryAt?: string;

  constructor(
    readonly code: NewsFetchErrorCode,
    message: string,
    details: { status?: number; retryAt?: string } = {},
  ) {
    super(message);
    this.name = 'NewsFetchError';
    this.status = details.status;
    this.retryAt = details.retryAt;
  }
}

const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_ARTICLES = 200;
const TIMEOUT_MS = 10_000;
const RETRYABLE_STATUS = new Set([500, 502, 503, 504]);
const compareIds = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);

function invalidResponse(): NewsFetchError {
  return new NewsFetchError('invalid-response', 'Источник вернул некорректные данные новостей.');
}

function text(value: unknown, maximum: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, maximum).trim() : null;
}

function httpsUrl(value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      url.hostname &&
      !url.username &&
      !url.password &&
      url.toString().length <= 2000
      ? url
      : null;
  } catch {
    return null;
  }
}

export function canonicalizeNewsUrl(value: string): string | null {
  const url = httpsUrl(value);
  if (!url) return null;
  url.hostname = url.hostname.toLowerCase();
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    const normalized = key.toLowerCase();
    if (normalized.startsWith('utm_') || normalized === 'fbclid') url.searchParams.delete(key);
  }
  return url.toString();
}

function publicationDate(value: unknown): string | null {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) ||
    !parseLocalDate(value.slice(0, 10)) ||
    Number(value.slice(11, 13)) > 23 ||
    Number(value.slice(14, 16)) > 59 ||
    Number(value.slice(17, 19)) > 59
  )
    return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function metadataText(record: Record<string, unknown>): string {
  return ['tags', 'categories', 'keywords']
    .flatMap((key) => {
      const value = record[key];
      return typeof value === 'string'
        ? [value]
        : Array.isArray(value)
          ? value.filter((item): item is string => typeof item === 'string')
          : [];
    })
    .join(' ');
}

export function classifyNewsCategories(
  title: string,
  description: string,
  metadata = '',
): NewsCategoryId[] {
  const content = `${title} ${description} ${metadata}`.toLowerCase();
  // SNAPI is explicitly a space-news source. Other labels require a keyword match.
  const categories: NewsCategoryId[] = ['space'];
  for (const rule of NEWS_CLASSIFICATION_RULES) {
    if (
      rule.keywords.some((keyword) =>
        new RegExp(`(?:^|[^a-z0-9])${keyword}(?:$|[^a-z0-9])`).test(content),
      )
    ) {
      categories.push(rule.categoryId);
    }
  }
  return categories;
}

function normalizeArticle(value: unknown, fetchedAt: string): NewsArticle | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const providerArticleId =
    typeof record.id === 'number' && Number.isSafeInteger(record.id) && record.id >= 0
      ? String(record.id)
      : typeof record.id === 'string' && /^[A-Za-z0-9._-]{1,120}$/.test(record.id)
        ? record.id
        : null;
  const title = text(record.title, 300);
  const description = text(record.summary, 3000);
  const sourceName = text(record.news_site, 120);
  const original = httpsUrl(record.url);
  if (!providerArticleId || !title || !description || !sourceName || !original) return null;
  const originalUrl = original.toString();
  const canonicalUrl = canonicalizeNewsUrl(originalUrl);
  if (!canonicalUrl) return null;
  return {
    id: `snapi:${providerArticleId}`,
    providerId: 'snapi',
    providerArticleId,
    originalUrl,
    canonicalUrl,
    title,
    description,
    publishedAt: publicationDate(record.published_at),
    sourceName,
    categoryIds: classifyNewsCategories(title, description, metadataText(record)),
    classificationVersion: NEWS_CLASSIFICATION_VERSION,
    fetchedAt,
  };
}

export function normalizeNewsPayload(payload: unknown, fetchedAt: string): NewsFeed {
  if (!Number.isFinite(Date.parse(fetchedAt))) throw invalidResponse();
  if (
    !payload ||
    typeof payload !== 'object' ||
    !Array.isArray((payload as { results?: unknown }).results)
  ) {
    throw invalidResponse();
  }
  const results = (payload as { results: unknown[] }).results;
  if (results.length === 0) return { articles: [], aliases: {} };
  const byId = new Map<string, NewsArticle>();
  for (const value of results.slice(0, MAX_ARTICLES)) {
    const article = normalizeArticle(value, fetchedAt);
    if (article) byId.set(article.id, article);
  }
  if (byId.size === 0) throw invalidResponse();
  const groups = new Map<string, NewsArticle[]>();
  for (const article of byId.values()) {
    const group = groups.get(article.canonicalUrl) ?? [];
    group.push(article);
    groups.set(article.canonicalUrl, group);
  }
  const articles: NewsArticle[] = [];
  const aliases: Record<string, string> = {};
  for (const group of groups.values()) {
    group.sort((left, right) => compareIds(left.id, right.id));
    const representative = group[0];
    const categoryIds = [...new Set(group.flatMap((article) => article.categoryIds))];
    articles.push({ ...representative, categoryIds });
    for (const duplicate of group.slice(1)) aliases[duplicate.id] = representative.id;
  }
  articles.sort(
    (left, right) =>
      (right.publishedAt ?? '').localeCompare(left.publishedAt ?? '') ||
      compareIds(left.id, right.id),
  );
  return { articles, aliases };
}

function retryTime(header: string | null, now: Date): string {
  const seconds = header !== null && /^\d+$/.test(header.trim()) ? Number(header) : NaN;
  const date = header === null ? NaN : Date.parse(header);
  const timestamp = Number.isFinite(seconds)
    ? now.getTime() + seconds * 1000
    : Number.isFinite(date) && date > now.getTime()
      ? date
      : now.getTime() + 60_000;
  return new Date(Math.min(timestamp, 8_640_000_000_000_000)).toISOString();
}

async function fetchOnce(options: {
  signal?: AbortSignal;
  fetcher: typeof fetch;
  now: () => Date;
}): Promise<NewsFeed> {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (options.signal?.aborted) throw new NewsFetchError('aborted', 'Загрузка новостей отменена.');
  options.signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  try {
    // Native browser fetch rejects an arbitrary object as its receiver.
    const fetcher = options.fetcher;
    const response = await fetcher(NEWS_API_URL, {
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      mode: 'cors',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (response.status === 429) {
      throw new NewsFetchError(
        'rate-limit',
        'Источник временно ограничил запросы. Повторите позже.',
        {
          status: 429,
          retryAt: retryTime(response.headers.get('Retry-After'), options.now()),
        },
      );
    }
    if (!response.ok) {
      throw new NewsFetchError('http', 'Не удалось получить новости от источника.', {
        status: response.status,
      });
    }
    const contentType = response.headers.get('Content-Type');
    if (contentType && !contentType.toLowerCase().includes('application/json'))
      throw invalidResponse();
    const length = Number(response.headers.get('Content-Length'));
    if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) throw invalidResponse();
    const body = await response.text();
    if (new TextEncoder().encode(body).byteLength > MAX_RESPONSE_BYTES) throw invalidResponse();
    let payload: unknown;
    try {
      payload = JSON.parse(body);
    } catch {
      throw invalidResponse();
    }
    return normalizeNewsPayload(payload, options.now().toISOString());
  } catch (reason) {
    if (options.signal?.aborted) throw new NewsFetchError('aborted', 'Загрузка новостей отменена.');
    if (timedOut)
      throw new NewsFetchError('timeout', 'Источник не ответил за 10 секунд. Повторите загрузку.');
    if (reason instanceof NewsFetchError) throw reason;
    throw new NewsFetchError(
      'network',
      'Не удалось связаться с источником новостей. Проверьте подключение.',
    );
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', abort);
  }
}

export async function fetchNewsFeed(
  options: {
    signal?: AbortSignal;
    fetcher?: typeof fetch;
    now?: () => Date;
  } = {},
): Promise<NewsFeed> {
  const resolved = {
    ...options,
    fetcher: options.fetcher ?? fetch,
    now: options.now ?? (() => new Date()),
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetchOnce(resolved);
    } catch (reason) {
      const retryable =
        reason instanceof NewsFetchError &&
        (reason.code === 'network' ||
          (reason.code === 'http' && RETRYABLE_STATUS.has(reason.status ?? 0)));
      if (attempt === 1 || !retryable) throw reason;
    }
  }
  throw new NewsFetchError('network', 'Не удалось связаться с источником новостей.');
}
