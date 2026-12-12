import { describe, expect, it } from 'vitest';
import {
  createNewsState,
  getNewsInteraction,
  INITIAL_VOTE_UPDATED_AT,
  isNewsSaved,
  newsArticleSchema,
  newsStateSchema,
  recordNewsViewState,
  registerNewsFeedState,
  resetNewsAdaptationState,
  setNewsBookmarkState,
  setNewsVoteState,
} from './news';
import type { ArticleInteraction, NewsArticle, NewsPersonalization, NewsVote } from './newsTypes';
import { createSnapshot } from './snapshot';
import { SnapshotRepository } from '../infrastructure/persistence/snapshotRepository';
import type { StorageLike } from '../ports/storage';

const now = '2026-12-12T10:00:00.000Z';
const later = '2026-12-12T11:00:00.000Z';
const actionId = (index: number) => `a4d25b7f-ecdf-4b99-949a-${String(index).padStart(12, '0')}`;

// Test-only article fixtures; production articles come from the network/cache adapter.
function article(id = 'snapi:30', canonicalUrl = 'https://example.test/space'): NewsArticle {
  return {
    id,
    providerId: 'snapi',
    providerArticleId: id.split(':')[1],
    originalUrl: `${canonicalUrl}?utm_source=test`,
    canonicalUrl,
    title: 'Тестовая публикация о космосе',
    description: 'Описание тестовой публикации.',
    publishedAt: null,
    sourceName: 'Test source',
    categoryIds: ['space', 'science'],
    classificationVersion: 1,
    fetchedAt: now,
  };
}

function interaction(articleId: string, vote: NewsVote, voteUpdatedAt = now): ArticleInteraction {
  return {
    articleId,
    canonicalUrl: article().canonicalUrl,
    categoryIdsSnapshot: ['space'],
    epoch: 0,
    viewed: false,
    vote,
    voteUpdatedAt,
    bookmarkSignal: false,
    updatedAt: now,
  };
}

describe('local news interactions', () => {
  it('starts empty with a versioned state and accepts real articles without a publication timestamp', () => {
    const state = createNewsState(now);
    expect(newsStateSchema.parse(state)).toEqual({
      algorithmVersion: 1,
      classifierVersion: 1,
      adaptationEpoch: 0,
      interactions: [],
      savedArticles: [],
      articleAliases: {},
      audit: [],
      lastRankingAt: now,
    });
    expect(newsArticleSchema.parse(article()).publishedAt).toBeNull();
    expect(getNewsInteraction(state, article())).toBeUndefined();
    expect(isNewsSaved(state, article())).toBe(false);
  });

  it('records a view once, keeps categories at the time of the first signal, and leaves vote time unchanged', () => {
    const initial = createNewsState(now);
    const viewed = recordNewsViewState(initial, article(), now, actionId(1));
    expect(getNewsInteraction(viewed, article())).toMatchObject({
      viewed: true,
      vote: 'none',
      bookmarkSignal: false,
      voteUpdatedAt: INITIAL_VOTE_UPDATED_AT,
      categoryIdsSnapshot: ['space', 'science'],
    });
    expect(viewed.audit).toHaveLength(1);
    expect(
      recordNewsViewState(viewed, { ...article(), categoryIds: ['business'] }, later, actionId(2)),
    ).toBe(viewed);
    expect(initial.interactions).toEqual([]);
    expect(viewed.lastRankingAt).toBe(now);
  });

  it('sets explicit desired votes, supports replacement/undo, and never double-records an unchanged vote', () => {
    const initial = createNewsState(now);
    expect(setNewsVoteState(initial, article(), 'none', now, actionId(1))).toBe(initial);
    const liked = setNewsVoteState(initial, article(), 'like', now, actionId(2));
    expect(setNewsVoteState(liked, article(), 'like', later, actionId(3))).toBe(liked);
    const disliked = setNewsVoteState(liked, article(), 'dislike', later, actionId(4));
    const undone = setNewsVoteState(disliked, article().id, 'none', later, actionId(5));
    expect(getNewsInteraction(undone, article())).toMatchObject({
      viewed: false,
      vote: 'none',
      voteUpdatedAt: later,
      bookmarkSignal: false,
    });
    expect(undone.audit.map(({ previous, value }) => [previous, value])).toEqual([
      ['none', 'like'],
      ['like', 'dislike'],
      ['dislike', 'none'],
    ]);
    expect(() => setNewsVoteState(undone, 'snapi:unknown', 'none', later, actionId(6))).toThrow(
      'не найдено',
    );
  });

  it('stores bookmark snapshots independently, keeps vote timestamps, and removes only the requested bookmark', () => {
    const first = article();
    const second = article('snapi:50', 'https://example.test/second');
    let state = setNewsBookmarkState(createNewsState(now), first, true, now, actionId(1));
    const firstSaved = state;
    expect(setNewsBookmarkState(state, first, true, later, actionId(2))).toBe(state);
    state = setNewsBookmarkState(state, second, true, later, actionId(3));
    state = registerNewsFeedState(state, [], {}, later);
    expect(state.savedArticles.map((item) => item.title)).toEqual([first.title, second.title]);
    expect(getNewsInteraction(state, first)?.voteUpdatedAt).toBe(INITIAL_VOTE_UPDATED_AT);
    const modifiedFeedCopy = {
      ...first,
      title: 'Новый заголовок',
      description: 'Изменённый текст.',
    };
    state = registerNewsFeedState(state, [modifiedFeedCopy], {}, later);
    expect(state.savedArticles[0].title).toBe(first.title);
    state = setNewsBookmarkState(state, first, false, later, actionId(4));
    expect(isNewsSaved(state, first)).toBe(false);
    expect(isNewsSaved(state, second)).toBe(true);
    expect(state.savedArticles).toHaveLength(1);
    expect(firstSaved.savedArticles[0]).toEqual(first);
    expect(getNewsInteraction(state, first)?.bookmarkSignal).toBe(false);
    expect(state.audit.filter((item) => item.action === 'bookmark')).toHaveLength(3);
  });

  it('deduplicates across evicted cache cycles using retained canonical URLs and remaps all references', () => {
    const original = article('snapi:30');
    const duplicate = article('snapi:20');
    let state = setNewsVoteState(createNewsState(now), original, 'like', now, actionId(1));
    state = setNewsBookmarkState(state, original, true, now, actionId(2));
    state = recordNewsViewState(state, original, now, actionId(3));
    state = registerNewsFeedState(
      state,
      [article('snapi:99', 'https://example.test/unrelated')],
      {},
      later,
    );
    state = registerNewsFeedState(state, [duplicate], { 'snapi:40': 'snapi:30' }, later);
    expect(state.articleAliases).toEqual({ 'snapi:30': 'snapi:20', 'snapi:40': 'snapi:20' });
    expect(state.interactions).toHaveLength(1);
    expect(state.interactions[0].articleId).toBe('snapi:20');
    expect(state.savedArticles[0].id).toBe('snapi:20');
    expect(state.savedArticles[0].providerArticleId).toBe('30');
    expect(state.audit.every((item) => item.articleId === 'snapi:20')).toBe(true);
    expect(getNewsInteraction(state, original)).toBe(getNewsInteraction(state, duplicate));
    expect(isNewsSaved(state, original)).toBe(true);
    expect(setNewsVoteState(state, original, 'like', later, actionId(4))).toBe(state);
    const undone = setNewsVoteState(state, 'snapi:40', 'none', later, actionId(5));
    expect(undone.interactions[0].vote).toBe('none');
    expect(undone.audit.at(-1)?.articleId).toBe('snapi:20');
  });

  it('merges duplicate signals without summing, using latest explicit vote and smallest source category snapshot', () => {
    const a = interaction('snapi:20', 'like');
    const b: ArticleInteraction = {
      ...interaction('snapi:30', 'dislike'),
      categoryIdsSnapshot: ['science'],
      viewed: true,
      bookmarkSignal: true,
    };
    const structurallyValid: NewsPersonalization = {
      ...createNewsState(now),
      interactions: [b, a],
      savedArticles: [article('snapi:30')],
      audit: [
        {
          id: actionId(1),
          articleId: 'snapi:30',
          epoch: 0,
          action: 'vote',
          previous: 'none',
          value: 'dislike',
          at: now,
        },
      ],
    };
    const merged = registerNewsFeedState(structurallyValid, [article('snapi:10')], {}, now);
    expect(merged.interactions).toEqual([
      {
        ...a,
        articleId: 'snapi:10',
        viewed: true,
        bookmarkSignal: true,
        vote: 'dislike',
      },
    ]);
    expect(merged.audit[0].articleId).toBe('snapi:10');
    expect(merged.savedArticles[0].id).toBe('snapi:10');
    const withLaterNone: NewsPersonalization = {
      ...structurallyValid,
      interactions: [a, { ...b, vote: 'none', voteUpdatedAt: later }],
    };
    expect(registerNewsFeedState(withLaterNone, [], {}, later).interactions[0].vote).toBe('none');
    expect(newsStateSchema.safeParse(merged).success).toBe(true);
    expect(structurallyValid.interactions).toHaveLength(2);
  });

  it('flattens aliases to the smallest ID, rejects cycles and conflicting canonical URLs, and skips unchanged feeds', () => {
    const initial = createNewsState(now);
    expect(registerNewsFeedState(initial, [article()], {}, now)).toBe(initial);
    const state = registerNewsFeedState(
      initial,
      [],
      {
        'snapi:30': 'snapi:20',
        'snapi:20': 'snapi:10',
      },
      now,
    );
    expect(state.articleAliases).toEqual({ 'snapi:20': 'snapi:10', 'snapi:30': 'snapi:10' });
    expect(registerNewsFeedState(state, [], state.articleAliases, now)).toBe(state);
    const cycles: Record<string, string>[] = [
      { 'snapi:10': 'snapi:10' },
      { 'snapi:10': 'snapi:20', 'snapi:20': 'snapi:10' },
    ];
    for (const aliases of cycles)
      expect(() => registerNewsFeedState(initial, [], aliases, now)).toThrow('цикл');
    expect(() =>
      registerNewsFeedState(
        initial,
        [article(), article('snapi:30', 'https://example.test/other')],
        {},
        now,
      ),
    ).toThrow('разные ссылки');
    expect(() =>
      registerNewsFeedState(
        initial,
        [article(), article('snapi:20', 'https://example.test/other')],
        { 'snapi:30': 'snapi:20' },
        now,
      ),
    ).toThrow('разные ссылки');
  });

  it('keeps audit bounded to the last 500 actual changes and preserves current interactions', () => {
    let state = createNewsState(now);
    for (let index = 1; index <= 505; index += 1)
      state = setNewsVoteState(
        state,
        article(),
        index % 2 === 0 ? 'like' : 'dislike',
        now,
        actionId(index),
      );
    expect(state.audit).toHaveLength(500);
    expect(state.audit[0].id).toBe(actionId(6));
    expect(state.audit.at(-1)?.id).toBe(actionId(505));
    expect(state.interactions).toHaveLength(1);
    expect(state.interactions[0].vote).toBe('dislike');
  });

  it('reads only the current adaptation epoch and preserves historical signals during reconciliation', () => {
    const old = setNewsVoteState(createNewsState(now), article(), 'like', now, actionId(1));
    const nextEpoch = { ...old, adaptationEpoch: 1 };
    expect(getNewsInteraction(nextEpoch, article())).toBeUndefined();
    const next = recordNewsViewState(nextEpoch, article(), later, actionId(2));
    expect(next.interactions).toHaveLength(2);
    expect(getNewsInteraction(next, article())).toMatchObject({
      epoch: 1,
      viewed: true,
      vote: 'none',
    });
    expect(next.interactions[0].vote).toBe('like');
  });

  it('resets learning while preserving saved snapshots, aliases and ranking time without restoring old bookmark signals', () => {
    const original = article();
    let state = setNewsBookmarkState(createNewsState(now), original, true, now, actionId(1));
    state = setNewsVoteState(state, original, 'like', now, actionId(2));
    state = recordNewsViewState(state, original, now, actionId(3));
    state = registerNewsFeedState(state, [article('snapi:20')], {}, now);
    const reset = resetNewsAdaptationState(state);
    expect(reset.adaptationEpoch).toBe(1);
    expect(reset.interactions).toEqual([]);
    expect(reset.audit).toEqual([]);
    expect(reset.savedArticles).toBe(state.savedArticles);
    expect(reset.articleAliases).toBe(state.articleAliases);
    expect(reset.lastRankingAt).toBe(state.lastRankingAt);
    expect(isNewsSaved(reset, original)).toBe(true);
    expect(setNewsBookmarkState(reset, original, true, later, actionId(4))).toBe(reset);
    const viewed = recordNewsViewState(reset, original, later, actionId(5));
    expect(viewed.interactions[0]).toMatchObject({
      epoch: 1,
      viewed: true,
      bookmarkSignal: false,
      vote: 'none',
    });
    const removed = setNewsBookmarkState(viewed, original, false, later, actionId(6));
    const savedAgain = setNewsBookmarkState(removed, original, true, later, actionId(7));
    expect(savedAgain.interactions[0].bookmarkSignal).toBe(true);
    expect(state.interactions[0].vote).toBe('like');
    expect(() =>
      resetNewsAdaptationState({ ...reset, adaptationEpoch: Number.MAX_SAFE_INTEGER }),
    ).toThrow('предел');
  });

  it('rejects unsafe URLs, missing descriptions, unknown categories/versions, references and duplicate records', () => {
    const valid = article();
    for (const invalid of [
      { ...valid, originalUrl: 'http://example.test/a' },
      { ...valid, originalUrl: 'https:///example.test/a' },
      { ...valid, originalUrl: 'https://example.test\\a' },
      { ...valid, canonicalUrl: 'https://user:secret@example.test/a' },
      { ...valid, originalUrl: 'javascript:alert(1)' },
      { ...valid, description: '' },
      { ...valid, description: undefined },
      { ...valid, categoryIds: [] },
      { ...valid, categoryIds: ['space', 'space'] },
      { ...valid, categoryIds: ['unknown'] },
      { ...valid, classificationVersion: 2 },
      { ...valid, publishedAt: 'unknown' },
      { ...valid, extra: true },
    ])
      expect(newsArticleSchema.safeParse(invalid).success).toBe(false);
    const state = recordNewsViewState(createNewsState(now), valid, now, actionId(1));
    const invalidStates = [
      { ...state, interactions: [...state.interactions, state.interactions[0]] },
      { ...state, interactions: [{ ...state.interactions[0], epoch: 1 }] },
      { ...state, savedArticles: [valid, valid] },
      { ...state, articleAliases: { 'snapi:30': 'snapi:20' } },
      { ...state, articleAliases: { 'snapi:40': 'snapi:30', 'snapi:30': 'snapi:20' } },
      { ...state, articleAliases: { 'snapi:10': 'snapi:20' } },
      { ...state, audit: [{ ...state.audit[0], articleId: 'snapi:999' }] },
      { ...state, audit: [{ ...state.audit[0], value: false }] },
      { ...state, audit: [...state.audit, state.audit[0]] },
      { ...state, adaptationEpoch: 0.5 },
      { ...state, classifierVersion: 2 },
    ];
    for (const invalid of invalidStates)
      expect(newsStateSchema.safeParse(invalid).success).toBe(false);
  });

  it('migrates schema 3 only in memory and preserves prior raw data if saving a news action fails', () => {
    class MemoryStorage implements StorageLike {
      raw: string | null = null;
      fail = false;
      getItem() {
        return this.raw;
      }
      setItem(_key: string, value: string) {
        if (this.fail) throw new DOMException('Full', 'QuotaExceededError');
        this.raw = value;
      }
      removeItem() {
        this.raw = null;
      }
    }
    const storage = new MemoryStorage();
    const clock = new Date(now);
    const snapshot = createSnapshot(clock, 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f');
    const { newsState: _newsState, ...oldData } = snapshot.data;
    const oldRaw = JSON.stringify({ ...snapshot, schemaVersion: 3, revision: 7, data: oldData });
    storage.raw = oldRaw;
    const repository = new SnapshotRepository(storage, 'test', { now: () => clock });
    const loaded = repository.load()!;
    expect(loaded.schemaVersion).toBe(4);
    expect(storage.raw).toBe(oldRaw);
    expect(repository.matchesSnapshot(loaded)).toBe(true);
    const next = {
      ...loaded,
      revision: 8,
      data: {
        ...loaded.data,
        newsState: setNewsVoteState(loaded.data.newsState, article(), 'like', now, actionId(2)),
      },
    };
    storage.fail = true;
    expect(() => repository.save(next, 7)).toThrow('не сохранены');
    expect(storage.raw).toBe(oldRaw);
    expect(repository.load()?.data.newsState.interactions).toEqual([]);
    storage.fail = false;
    repository.save(next, 7);
    expect(repository.load()).toEqual(next);
    expect(getNewsInteraction(repository.load()!.data.newsState, article())?.vote).toBe('like');
  });
});
