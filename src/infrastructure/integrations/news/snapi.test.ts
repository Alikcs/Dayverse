import { afterEach, describe, expect, it, vi } from 'vitest';
import { NEWS_FIXTURE_PAYLOAD } from '../../../test/fixtures/news';
import {
  canonicalizeNewsUrl,
  classifyNewsCategories,
  fetchNewsFeed,
  NEWS_API_URL,
  NewsFetchError,
  normalizeNewsPayload,
} from './snapi';

const NOW = '2026-12-12T09:00:00.000Z';
const now = () => new Date(NOW);
const response = (payload: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const article = (overrides: Record<string, unknown> = {}) => ({
  ...NEWS_FIXTURE_PAYLOAD.results[0],
  ...overrides,
});

afterEach(() => vi.useRealTimers());

describe('нормализация SNAPI', () => {
  it('проверяет обязательные поля, нормализует дату и классифицирует несколько тем', () => {
    const feed = normalizeNewsPayload(NEWS_FIXTURE_PAYLOAD, NOW);
    expect(feed.articles).toHaveLength(3);
    expect(feed.articles[0]).toMatchObject({
      id: 'snapi:101',
      providerArticleId: '101',
      description: NEWS_FIXTURE_PAYLOAD.results[0].summary,
      publishedAt: '2026-12-12T08:00:00.000Z',
      canonicalUrl: 'https://example.test/research?edition=1',
      categoryIds: ['space', 'science'],
      classificationVersion: 1,
      fetchedAt: NOW,
    });
    expect(feed.articles[1].categoryIds).toEqual(['space', 'technology', 'business']);
    expect(feed.articles[2].publishedAt).toBeNull();
    expect(feed.articles[2].categoryIds).toEqual(['space']);
    expect(feed.articles[0].originalUrl).toContain('utm_source=fixture#details');
  });

  it('отбрасывает неполные описания и опасные URL вместо выдуманного контента', () => {
    const feed = normalizeNewsPayload(
      {
        results: [
          article({ id: 1, summary: '' }),
          article({ id: 2, summary: null }),
          article({ id: 3, url: 'http://example.test/insecure' }),
          article({ id: 4, url: 'https://user:password@example.test/private' }),
          article({ id: 5, title: '  ' }),
          article({ id: 6, news_site: null }),
          article({ id: 7, published_at: 'unknown' }),
        ],
      },
      NOW,
    );
    expect(feed.articles).toHaveLength(1);
    expect(feed.articles[0].id).toBe('snapi:7');
    expect(feed.articles[0].publishedAt).toBeNull();
  });

  it('ограничивает длину текста и различает пустую ленту от некорректного ответа', () => {
    const feed = normalizeNewsPayload(
      {
        results: [
          article({
            title: 't'.repeat(500),
            summary: 'd'.repeat(5000),
            news_site: 's'.repeat(200),
          }),
        ],
      },
      NOW,
    );
    expect(feed.articles[0].title).toHaveLength(300);
    expect(feed.articles[0].description).toHaveLength(3000);
    expect(feed.articles[0].sourceName).toHaveLength(120);
    expect(normalizeNewsPayload({ results: [] }, NOW)).toEqual({ articles: [], aliases: {} });
    for (const payload of [null, {}, { results: {} }, { results: [article({ summary: null })] }]) {
      expect(() => normalizeNewsPayload(payload, NOW)).toThrow(NewsFetchError);
    }
  });

  it('не превращает невозможную дату публикации в другой день, учитывает корректный timezone offset', () => {
    const feed = normalizeNewsPayload(
      {
        results: [
          article({
            id: 1,
            url: 'https://example.test/invalid-day',
            published_at: '2026-02-31T08:00:00Z',
          }),
          article({
            id: 2,
            url: 'https://example.test/invalid-time',
            published_at: '2026-12-12T24:00:00Z',
          }),
          article({
            id: 3,
            url: 'https://example.test/valid-offset',
            published_at: '2026-12-12T11:00:00+03:00',
          }),
        ],
      },
      NOW,
    );
    expect(feed.articles.find((item) => item.id === 'snapi:1')?.publishedAt).toBeNull();
    expect(feed.articles.find((item) => item.id === 'snapi:2')?.publishedAt).toBeNull();
    expect(feed.articles.find((item) => item.id === 'snapi:3')?.publishedAt).toBe(
      '2026-12-12T08:00:00.000Z',
    );
  });

  it('сводит только совпадающие canonical URL к минимальному ID и сохраняет aliases', () => {
    const feed = normalizeNewsPayload(
      {
        results: [
          article({ id: 9, url: 'https://EXAMPLE.test/a?edition=1&utm_source=test#part' }),
          article({
            id: 2,
            url: 'https://example.test/a?edition=1&fbclid=test',
            summary: 'A software contract.',
          }),
          article({ id: 3, url: 'https://example.test/a?edition=2' }),
          article({ id: 4, url: 'https://example.test/A?edition=1' }),
          article({
            id: 3,
            url: 'https://example.test/a?edition=2',
            title: '[TEST FIXTURE] Updated title',
          }),
        ],
      },
      NOW,
    );
    expect(feed.articles).toHaveLength(3);
    expect(feed.aliases).toEqual({ 'snapi:9': 'snapi:2' });
    expect(feed.articles.find((item) => item.id === 'snapi:2')?.categoryIds).toEqual([
      'space',
      'science',
      'technology',
      'business',
    ]);
    expect(feed.articles.find((item) => item.id === 'snapi:3')?.title).toBe(
      '[TEST FIXTURE] Updated title',
    );
  });

  it('сохраняет смысловые query и путь, а словарь не находит ai внутри said', () => {
    expect(
      canonicalizeNewsUrl(
        'https://EXAMPLE.test/Path?edition=1&utm_Source=x&token=public&fbclid=x#part',
      ),
    ).toBe('https://example.test/Path?edition=1&token=public');
    expect(canonicalizeNewsUrl('https://user@example.test/a')).toBeNull();
    expect(classifyNewsCategories('Crew said hello', 'A quiet day in orbit.')).toEqual(['space']);
    expect(classifyNewsCategories('Orbit', 'Daily note.', 'science software company')).toEqual([
      'space',
      'science',
      'technology',
      'business',
    ]);
  });

  it('использует бинарный порядок ID для representative и одинаковых дат независимо от locale', () => {
    const feed = normalizeNewsPayload(
      {
        results: [
          article({ id: 'a', url: 'https://example.test/duplicate' }),
          article({ id: 'A', url: 'https://example.test/duplicate' }),
          article({ id: 'a_', url: 'https://example.test/lowercase' }),
          article({ id: 'Z', url: 'https://example.test/uppercase' }),
        ],
      },
      NOW,
    );
    expect(feed.aliases).toEqual({ 'snapi:a': 'snapi:A' });
    expect(feed.articles.map((item) => item.id)).toEqual(['snapi:A', 'snapi:Z', 'snapi:a_']);
  });
});

describe('публичный HTTP-контракт адаптера', () => {
  it('вызывает fetch как свободную функцию, не подставляя options вместо browser receiver', async () => {
    const fetcher = vi.fn<typeof fetch>(function (this: unknown) {
      if (this !== undefined) throw new TypeError('Illegal invocation');
      return Promise.resolve(response(NEWS_FIXTURE_PAYLOAD));
    });
    await expect(fetchNewsFeed({ fetcher, now })).resolves.toHaveProperty('articles');
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.contexts).toEqual([undefined]);
  });

  it('отправляет только фиксированный GET без cookies, referrer и персональных параметров', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(NEWS_FIXTURE_PAYLOAD));
    const feed = await fetchNewsFeed({ fetcher, now });
    expect(feed.articles).toHaveLength(3);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe(NEWS_API_URL);
    expect(options).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      mode: 'cors',
      headers: { Accept: 'application/json' },
    });
    expect(options?.body).toBeUndefined();
    expect(options?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each(['network', 'temporary-http'])(
    'повторяет временный сбой не более одного раза: %s',
    async (failure) => {
      const fetcher = vi.fn<typeof fetch>();
      if (failure === 'network') fetcher.mockRejectedValueOnce(new TypeError('offline'));
      else fetcher.mockResolvedValueOnce(response({}, 503));
      fetcher.mockResolvedValueOnce(response(NEWS_FIXTURE_PAYLOAD));
      await expect(fetchNewsFeed({ fetcher, now })).resolves.toHaveProperty('articles');
      expect(fetcher).toHaveBeenCalledTimes(2);
      const failing = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline'));
      await expect(fetchNewsFeed({ fetcher: failing, now })).rejects.toMatchObject({
        code: 'network',
      });
      expect(failing).toHaveBeenCalledTimes(2);
    },
  );

  it.each(['120', 'Sat, 12 Dec 2026 09:02:00 GMT'])(
    'учитывает Retry-After без немедленного повтора: %s',
    async (header) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValue(response({}, 429, { 'Retry-After': header }));
      await expect(fetchNewsFeed({ fetcher, now })).rejects.toMatchObject({
        code: 'rate-limit',
        status: 429,
        retryAt: '2026-12-12T09:02:00.000Z',
      });
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );

  it.each([400, 401, 404, 501])('не повторяет постоянную HTTP-ошибку %i', async (status) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({}, status));
    await expect(fetchNewsFeed({ fetcher, now })).rejects.toMatchObject({ code: 'http', status });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('отличает некорректный JSON/HTML и слишком большой ответ от пустых results', async () => {
    for (const serverResponse of [
      new Response('{broken', { headers: { 'Content-Type': 'application/json' } }),
      new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } }),
      response({}, 200, { 'Content-Length': '1000001' }),
      response({ results: [article({ summary: '' })] }),
    ]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(serverResponse);
      await expect(fetchNewsFeed({ fetcher, now })).rejects.toMatchObject({
        code: 'invalid-response',
      });
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
    await expect(
      fetchNewsFeed({
        fetcher: vi.fn<typeof fetch>().mockResolvedValue(response({ results: [] })),
        now,
      }),
    ).resolves.toEqual({ articles: [], aliases: {} });
  });

  it('прерывает зависший запрос через 10 секунд и не запускает повтор', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    const result = expect(fetchNewsFeed({ fetcher, now })).rejects.toMatchObject({
      code: 'timeout',
    });
    await vi.advanceTimersByTimeAsync(10_000);
    await result;
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('объединяет сигнал отмены пользователя с таймаутом и не повторяет отмену', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>(
      (_input, options) =>
        new Promise<Response>((_resolve, reject) => {
          options?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    );
    const result = expect(
      fetchNewsFeed({ fetcher, now, signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'aborted' });
    controller.abort();
    await result;
    expect(fetcher).toHaveBeenCalledTimes(1);
    fetcher.mockClear();
    await expect(fetchNewsFeed({ fetcher, now, signal: controller.signal })).rejects.toMatchObject({
      code: 'aborted',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
