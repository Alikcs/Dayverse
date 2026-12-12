import { describe, expect, it, vi } from 'vitest';
import type { StorageLike } from '../../../ports/storage';
import { NEWS_FIXTURE_PAYLOAD } from '../../../test/fixtures/news';
import { readNewsCache, writeNewsCache, type NewsCacheEnvelope } from './cache';
import { normalizeNewsPayload } from './snapi';

const KEY = 'test:news-cache';
const NOW = new Date('2026-12-12T09:00:00.000Z');
function fixture(): NewsCacheEnvelope {
  return {
    cacheVersion: 1,
    feed: normalizeNewsPayload(NEWS_FIXTURE_PAYLOAD, NOW.toISOString()),
    fetchedAt: NOW.toISOString(),
    expiresAt: '2026-12-12T09:30:00.000Z',
  };
}
function memory(): StorageLike & { values: Map<string, string> } {
  const values = new Map<string, string>([['personal-state', 'keep personal records']]);
  return {
    values,
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      values.delete(key);
    }),
  };
}

describe('отдельный кеш новостей', () => {
  it('проверяет roundtrip и сохраняет просроченную копию для явного offline-режима', () => {
    const storage = memory();
    writeNewsCache(storage, KEY, fixture());
    expect(readNewsCache(storage, KEY, NOW)).toEqual(fixture());
    expect(readNewsCache(storage, KEY, new Date('2026-12-13T09:00:00Z'))).toEqual(fixture());
    expect(storage.values.get('personal-state')).toBe('keep personal records');
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('игнорирует повреждение, неизвестную версию, небезопасную ссылку и неверные aliases без удаления данных', () => {
    const storage = memory();
    const invalidArticle = fixture();
    invalidArticle.feed.articles[0].originalUrl = 'https://user:secret@example.test/a';
    const invalidAlias = fixture();
    invalidAlias.feed.aliases = { 'snapi:999': 'snapi:missing' };
    const duplicate = fixture();
    duplicate.feed.articles.push(duplicate.feed.articles[0]);
    for (const raw of [
      '{broken',
      JSON.stringify({ ...fixture(), cacheVersion: 2 }),
      JSON.stringify(invalidArticle),
      JSON.stringify(invalidAlias),
      JSON.stringify(duplicate),
    ]) {
      storage.values.set(KEY, raw);
      expect(readNewsCache(storage, KEY, NOW)).toBeNull();
      expect(storage.values.get(KEY)).toBe(raw);
      expect(storage.values.get('personal-state')).toBe('keep personal records');
    }
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(storage.removeItem).not.toHaveBeenCalled();
  });

  it('ограничивает число карточек и размер JSON перед записью', () => {
    const storage = memory();
    const tooMany = fixture();
    tooMany.feed.articles = Array.from({ length: 201 }, (_, index) => ({
      ...tooMany.feed.articles[0],
      id: `snapi:${index}`,
      providerArticleId: String(index),
      originalUrl: `https://example.test/${index}`,
      canonicalUrl: `https://example.test/${index}`,
    }));
    expect(() => writeNewsCache(storage, KEY, tooMany)).toThrow();
    const tooLarge = fixture();
    tooLarge.feed.articles = Array.from({ length: 200 }, (_, index) => ({
      ...tooLarge.feed.articles[0],
      id: `snapi:${index}`,
      providerArticleId: String(index),
      originalUrl: `https://example.test/${index}`,
      canonicalUrl: `https://example.test/${index}`,
      description: 'я'.repeat(3000),
    }));
    expect(() => writeNewsCache(storage, KEY, tooLarge)).toThrow('размер');
    storage.values.set(KEY, JSON.stringify(tooLarge));
    expect(readNewsCache(storage, KEY, NOW)).toBeNull();
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it('отказ локального хранилища не затрагивает личное состояние', () => {
    const storage = memory();
    storage.setItem = vi.fn(() => {
      throw new DOMException('Test quota', 'QuotaExceededError');
    });
    expect(() => writeNewsCache(storage, KEY, fixture())).toThrow('Test quota');
    expect(storage.values.get('personal-state')).toBe('keep personal records');
    expect(storage.removeItem).not.toHaveBeenCalled();
  });
});
