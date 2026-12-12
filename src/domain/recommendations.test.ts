import { describe, expect, it } from 'vitest';
import {
  calculateCategoryWeights,
  explainNewsArticle,
  getArticleSignal,
  rankNews,
} from './recommendations';
import {
  createNewsState,
  recordNewsViewState,
  setNewsBookmarkState,
  setNewsVoteState,
} from './news';
import type {
  ArticleInteraction,
  NewsAction,
  NewsArticle,
  NewsCategoryId,
  NewsPersonalization,
} from './newsTypes';
import { INTERESTS } from './profile';
import { createSnapshot, validateSnapshot } from './snapshot';

const now = '2026-12-12T10:00:00.000Z';
const id = (number: number) => `a4d25b7f-ecdf-4b99-949a-${String(number).padStart(12, '0')}`;

// Test-only fixtures with explicit categories and time; no production fixture imports.
function article(
  number: number,
  categories: NewsCategoryId[] = ['technology'],
  ageHours = 0,
): NewsArticle {
  return {
    id: `snapi:${number}`,
    providerId: 'snapi',
    providerArticleId: String(number),
    originalUrl: `https://example.test/${number}`,
    canonicalUrl: `https://example.test/${number}`,
    title: `Тестовая новость ${number}`,
    description: 'Тестовое описание',
    sourceName: 'Test source',
    categoryIds: categories,
    publishedAt: new Date(Date.parse(now) - ageHours * 3_600_000).toISOString(),
    classificationVersion: 1,
    fetchedAt: now,
  };
}

function interaction(
  number: number,
  overrides: Partial<ArticleInteraction> = {},
): ArticleInteraction {
  return {
    articleId: `snapi:${number}`,
    canonicalUrl: `https://example.test/${number}`,
    categoryIdsSnapshot: ['technology'],
    epoch: 0,
    viewed: false,
    vote: 'none',
    voteUpdatedAt: now,
    bookmarkSignal: false,
    updatedAt: now,
    ...overrides,
  };
}

function stateWith(...interactions: ArticleInteraction[]): NewsPersonalization {
  return { ...createNewsState(now), interactions };
}

describe('transparent recommendation weights', () => {
  it('chooses the latest public metadata for repeated provider IDs independently of response order', () => {
    const older = { ...article(1), fetchedAt: '2026-12-11T10:00:00.000Z' };
    const updated = { ...article(1), title: 'Updated test publication', publishedAt: null };
    for (const candidates of [
      [older, updated],
      [updated, older],
    ]) {
      const ranked = rankNews(candidates, [], createNewsState(now), now);
      expect(ranked).toHaveLength(1);
      expect(ranked[0].article).toEqual(updated);
      expect(ranked[0].explanation.freshness).toBe(0);
    }
    // Equal fetch timestamps still resolve a newer source revision consistently.
    const previousRevision = { ...article(2, ['science'], 48), title: 'Previous test revision' };
    const currentRevision = article(2, ['science']);
    for (const candidates of [
      [previousRevision, currentRevision],
      [currentRevision, previousRevision],
    ]) {
      expect(rankNews(candidates, [], createNewsState(now), now)[0].article).toEqual(
        currentRevision,
      );
    }
    const conflictingHeadline = { ...currentRevision, title: 'Another test headline' };
    // Providers can send conflicting copies with identical timestamps. Input order is not authority.
    expect(rankNews([currentRevision, conflictingHeadline], [], createNewsState(now), now)).toEqual(
      rankNews([conflictingHeadline, currentRevision], [], createNewsState(now), now),
    );
  });

  it('keeps undated publications deterministic without inventing freshness from fetch time', () => {
    const undated = [3, 1, 2].map((number) => ({ ...article(number), publishedAt: null }));
    const old = article(4, ['technology'], 200);
    const ranked = rankNews([...undated, old], [], createNewsState(now), now);
    expect(ranked.map(({ article }) => article.id)).toEqual([
      'snapi:4',
      'snapi:1',
      'snapi:2',
      'snapi:3',
    ]);
    expect(ranked.every(({ explanation }) => explanation.freshness === 0)).toBe(true);
    expect(rankNews([old, ...[...undated].reverse()], [], createNewsState(now), now)).toEqual(
      ranked,
    );
  });

  it('uses the exact state signal, with dislike dominating every positive state', () => {
    expect(getArticleSignal()).toBe(0);
    expect(getArticleSignal(interaction(1))).toBe(0);
    expect(getArticleSignal(interaction(1, { viewed: true }))).toBe(1);
    expect(getArticleSignal(interaction(1, { vote: 'like' }))).toBe(3);
    expect(getArticleSignal(interaction(1, { bookmarkSignal: true }))).toBe(4);
    expect(
      getArticleSignal(interaction(1, { viewed: true, vote: 'like', bookmarkSignal: true })),
    ).toBe(8);
    expect(
      getArticleSignal(interaction(1, { viewed: true, vote: 'dislike', bookmarkSignal: true })),
    ).toBe(-4);
    expect(
      getArticleSignal(interaction(1, { vote: 'unknown' as ArticleInteraction['vote'] })),
    ).toBe(0);
  });

  it('maps only exact covered profile interests and changes B without erasing learned state', () => {
    const state = stateWith(interaction(1, { viewed: true }));
    const allInterests = calculateCategoryWeights(
      INTERESTS.map((item) => item.id),
      state,
    );
    expect(allInterests.filter((item) => item.base === 3).map((item) => item.categoryId)).toEqual([
      'science',
      'technology',
      'space',
      'business',
    ]);
    expect(
      calculateCategoryWeights(['finance', 'career', 'learning', 'other'], state).every(
        (item) => item.base === 0,
      ),
    ).toBe(true);
    expect(
      calculateCategoryWeights(['technology'], state).find(
        (item) => item.categoryId === 'technology',
      ),
    ).toMatchObject({ base: 3, rawLearned: 1, learned: 1, weight: 4, signalCount: 1 });
    expect(
      calculateCategoryWeights([], state).find((item) => item.categoryId === 'technology'),
    ).toMatchObject({ base: 0, rawLearned: 1, learned: 1, weight: 1 });
  });

  it('splits a signal across unique categories, and uses other for missing/unknown categories', () => {
    const multi = interaction(1, {
      categoryIdsSnapshot: ['science', 'technology', 'science'],
      viewed: true,
      vote: 'like',
      bookmarkSignal: true,
    });
    const weights = calculateCategoryWeights([], stateWith(multi));
    expect(weights.find((item) => item.categoryId === 'science')).toMatchObject({
      rawLearned: 4,
      signalCount: 1,
    });
    expect(weights.find((item) => item.categoryId === 'technology')).toMatchObject({
      rawLearned: 4,
      signalCount: 1,
    });
    const fallback = calculateCategoryWeights(
      [],
      stateWith(
        interaction(2, { categoryIdsSnapshot: [], vote: 'like' }),
        interaction(3, {
          categoryIdsSnapshot: ['unknown'] as unknown as NewsCategoryId[],
          viewed: true,
        }),
      ),
    );
    expect(fallback.find((item) => item.categoryId === 'other')?.rawLearned).toBe(4);
  });

  it('clamps learned weights after retaining raw contributions and before adding profile interest', () => {
    const positives = Array.from({ length: 4 }, (_, index) =>
      interaction(index + 1, { viewed: true, vote: 'like' }),
    );
    const positive = calculateCategoryWeights(['technology'], stateWith(...positives)).find(
      (item) => item.categoryId === 'technology',
    );
    expect(positive).toMatchObject({
      rawLearned: 16,
      learned: 12,
      base: 3,
      weight: 15,
      signalCount: 4,
    });
    const negative = calculateCategoryWeights(
      ['technology'],
      stateWith(...positives.map((item) => ({ ...item, vote: 'dislike' as const }))),
    ).find((item) => item.categoryId === 'technology');
    expect(negative).toMatchObject({ rawLearned: -16, learned: -8, base: 3, weight: -5 });
  });

  it('counts current unique articles only and merges alias/canonical duplicates instead of adding contributions', () => {
    const first = interaction(20, { categoryIdsSnapshot: ['science'], viewed: true, vote: 'like' });
    const duplicate = interaction(30, {
      canonicalUrl: first.canonicalUrl,
      categoryIdsSnapshot: ['space'],
      bookmarkSignal: true,
      vote: 'dislike',
    });
    const state = {
      ...stateWith(duplicate, first, interaction(99, { epoch: 1, vote: 'like' })),
      articleAliases: { 'snapi:30': 'snapi:10', 'snapi:20': 'snapi:10' },
    };
    const weights = calculateCategoryWeights([], state);
    expect(weights.find((item) => item.categoryId === 'science')).toMatchObject({
      rawLearned: -4,
      signalCount: 1,
    });
    expect(weights.find((item) => item.categoryId === 'space')?.rawLearned).toBe(0);
    expect(weights).toEqual(
      calculateCategoryWeights([], { ...state, interactions: [...state.interactions].reverse() }),
    );
    const latestNone = {
      ...duplicate,
      vote: 'none' as const,
      voteUpdatedAt: '2026-12-12T11:00:00.000Z',
    };
    // OR retains one view + one bookmark; an explicit newer undo defeats the older dislike.
    expect(
      calculateCategoryWeights([], stateWith(first, latestNone)).find(
        (item) => item.categoryId === 'science',
      )?.rawLearned,
    ).toBe(5);
  });
});

describe('deterministic news ranking and explanations', () => {
  it('matches the specification score example and applies the viewed penalty without extra bookmark position bonus', () => {
    const state = stateWith(interaction(1, { viewed: true, vote: 'like' }));
    const old = explainNewsArticle(article(1), ['technology'], state, now);
    const fresh = explainNewsArticle(article(2), ['technology'], state, now);
    expect(fresh).toMatchObject({
      topic: 7,
      topicContribution: 42,
      freshness: 10,
      seenPenalty: 0,
      score: 52,
    });
    expect(old).toMatchObject({ signal: 4, seenPenalty: 6, score: 46 });
    const bookmarked = stateWith(interaction(1, { bookmarkSignal: true }));
    expect(explainNewsArticle(article(1), [], bookmarked, now).score).toBe(
      explainNewsArticle(article(2), [], bookmarked, now).score,
    );
  });

  it('uses exact 0/84/168 hour freshness and gives no bonus to missing, malformed or future publication dates', () => {
    const state = createNewsState(now);
    expect(
      [0, 84, 168, 300].map(
        (age) => explainNewsArticle(article(1, ['space'], age), [], state, now).freshness,
      ),
    ).toEqual([10, 5, 0, 0]);
    for (const publishedAt of [null, 'not-a-date', '2026-12-13T10:00:00.000Z']) {
      const explanation = explainNewsArticle({ ...article(1), publishedAt }, [], state, now);
      expect(explanation.freshness).toBe(0);
      expect(Number.isFinite(explanation.score)).toBe(true);
    }
    expect(() => rankNews([article(1)], [], state, 'tomorrow')).toThrow('время');
  });

  it('orders by unrounded score, publication time and explicit ID comparison independently of input order', () => {
    const state = stateWith(interaction(99, { viewed: true }));
    const high = article(20, ['technology'], 100.5); // Score ~10.018; rounds to the same 10.0 as science.
    const newer = article(10, ['science']);
    const ranked = rankNews([newer, high], [], state, now);
    expect(ranked[0].article.id).toBe(high.id);
    expect(ranked[0].explanation.score.toFixed(1)).toBe(ranked[1].explanation.score.toFixed(1));
    const same = [article(2), article(10), article(1)];
    expect(rankNews(same, [], createNewsState(now), now).map((item) => item.article.id)).toEqual([
      'snapi:1',
      'snapi:10',
      'snapi:2',
    ]);
    expect(rankNews([...same].reverse(), [], createNewsState(now), now)).toEqual(
      rankNews(same, [], createNewsState(now), now),
    );
    expect(same.map((item) => item.id)).toEqual(['snapi:2', 'snapi:10', 'snapi:1']);
  });

  it('deduplicates IDs, canonical URLs and retained aliases, preserving the deterministic representative', () => {
    const first = article(20);
    const duplicate = { ...article(30), canonicalUrl: first.canonicalUrl };
    const olderCopy = {
      ...first,
      title: 'Старый тестовый заголовок',
      fetchedAt: '2026-12-11T10:00:00.000Z',
    };
    const state = {
      ...createNewsState(now),
      articleAliases: { 'snapi:20': 'snapi:10', 'snapi:30': 'snapi:10' },
    };
    const ranked = rankNews([duplicate, olderCopy, first], [], state, now);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].article).toBe(first);
    expect(ranked[0].explanation.articleId).toBe('snapi:10');
    expect(rankNews([first, olderCopy, duplicate], [], state, now)).toEqual(ranked);
  });

  it('hides dislikes in normal ranking but still explains their negative contribution in saved/hidden views', () => {
    const state = stateWith(
      interaction(1, { viewed: true, vote: 'dislike', bookmarkSignal: true }),
    );
    expect(
      rankNews([article(1), article(2)], [], state, now).map((item) => item.article.id),
    ).toEqual(['snapi:2']);
    const explanation = explainNewsArticle(article(1), [], state, now);
    expect(explanation.signal).toBe(-4);
    expect(explanation.categories[0]).toMatchObject({
      rawLearned: -4,
      weight: -4,
      share: 1,
      scoreContribution: -24,
    });
    expect(explanation.reason.kind).toBe('fallback');
  });

  it('chooses exploration on every fifth slot from the best remaining eligible candidates without duplicates', () => {
    const main = Array.from({ length: 12 }, (_, index) => article(100 + index));
    const neutral = [
      article(201, ['science']),
      article(202, ['science']),
      article(203, ['science']),
    ];
    const ranked = rankNews([...neutral, ...main], ['technology'], createNewsState(now), now);
    expect([4, 9, 14].map((position) => ranked[position].article.id)).toEqual([
      'snapi:201',
      'snapi:202',
      'snapi:203',
    ]);
    expect(
      ranked
        .filter((item) => item.explanation.exploration)
        .map((item) => item.explanation.reason.kind),
    ).toEqual(['exploration', 'exploration', 'exploration']);
    expect(new Set(ranked.map((item) => item.article.id)).size).toBe(15);
    expect(ranked).toEqual(
      rankNews([...main, ...neutral].reverse(), ['technology'], createNewsState(now), now),
    );
  });

  it('uses nonzero signal counts rather than cancelled learned weights to identify a new topic', () => {
    const state = stateWith(
      interaction(90, { categoryIdsSnapshot: ['science'], viewed: true, vote: 'like' }),
      interaction(91, { categoryIdsSnapshot: ['science'], vote: 'dislike' }),
    );
    expect(
      calculateCategoryWeights([], state).find((item) => item.categoryId === 'science'),
    ).toMatchObject({ learned: 0, signalCount: 2 });
    const main = Array.from({ length: 6 }, (_, index) => article(100 + index));
    const ranked = rankNews(
      [...main, article(200, ['science']), article(201, ['business'])],
      ['technology'],
      state,
      now,
    );
    expect(ranked[4].article.id).toBe('snapi:201');
    expect(ranked[4].explanation.exploration).toBe(true);
  });

  it('rejects exploration candidates with a strongly negative category or an existing view, and falls back normally', () => {
    const state = stateWith(
      interaction(90, { vote: 'dislike' }),
      interaction(200, { categoryIdsSnapshot: ['business'], viewed: true }),
    );
    const main = Array.from({ length: 6 }, (_, index) => article(100 + index, ['business']));
    const ranked = rankNews(
      [...main, article(200, ['science']), article(201, ['science', 'technology'])],
      ['business'],
      state,
      now,
    );
    expect(ranked[4].article.id).toBe('snapi:104');
    expect(ranked.every((item) => !item.explanation.exploration)).toBe(true);
    expect(
      rankNews(main.slice(0, 4), [], createNewsState(now), now).every(
        (item) => !item.explanation.exploration,
      ),
    ).toBe(true);
  });

  it('applies category, source and normalized local text filters before selecting exploration slots', () => {
    const main = Array.from({ length: 6 }, (_, index) => ({
      ...article(100 + index),
      title: `ＦＬＩＧＨＴ ${index}`,
      sourceName: 'Mission Desk',
    }));
    const neutral = {
      ...article(200, ['science']),
      title: 'Other topic',
      sourceName: 'Other source',
    };
    const state = createNewsState(now);
    for (const filters of [
      { categoryId: 'technology' as const },
      { sourceName: 'mission desk' },
      { query: '  flight  ' },
    ]) {
      const ranked = rankNews([...main, neutral], ['technology'], state, now, filters);
      expect(ranked).toHaveLength(6);
      expect(
        ranked.every((item) => item.article.id !== neutral.id && !item.explanation.exploration),
      ).toBe(true);
    }
    expect(rankNews(main, [], state, now, { query: 'not present' })).toEqual([]);
    expect(rankNews(main, [], state, now, { query: 'тестовое описание' })).toHaveLength(6);
  });

  it('returns all factor values and a deterministic positive category reason, retaining negative category details', () => {
    const multi = article(1, ['space', 'science']);
    const tied = explainNewsArticle(multi, ['space', 'science'], createNewsState(now), now);
    expect(tied.reason).toEqual({ kind: 'category', categoryId: 'science' });
    expect(tied.categories).toEqual([
      {
        categoryId: 'science',
        base: 3,
        rawLearned: 0,
        learned: 0,
        weight: 3,
        signalCount: 0,
        share: 0.5,
        topicContribution: 1.5,
        scoreContribution: 9,
      },
      {
        categoryId: 'space',
        base: 3,
        rawLearned: 0,
        learned: 0,
        weight: 3,
        signalCount: 0,
        share: 0.5,
        topicContribution: 1.5,
        scoreContribution: 9,
      },
    ]);
    const negative = stateWith(interaction(9, { categoryIdsSnapshot: ['space'], vote: 'dislike' }));
    const mixed = explainNewsArticle(multi, ['science'], negative, now);
    expect(mixed.categories.find((item) => item.categoryId === 'space')?.scoreContribution).toBe(
      -12,
    );
    expect(mixed.reason).toEqual({ kind: 'category', categoryId: 'science' });
    expect(mixed.topicContribution).toBe(-3);
    expect(
      explainNewsArticle({ ...article(1), publishedAt: null }, [], createNewsState(now), now).reason
        .kind,
    ).toBe('fallback');
  });

  it('shows only the last five related actions of the current epoch, including retained aliases', () => {
    const actions: NewsAction[] = Array.from({ length: 8 }, (_, index) => ({
      id: id(index + 1),
      articleId: 'snapi:20',
      epoch: 1,
      action: 'view',
      previous: false,
      value: true,
      at: now,
    }));
    const state = {
      ...stateWith(interaction(10, { epoch: 1 })),
      adaptationEpoch: 1,
      articleAliases: { 'snapi:20': 'snapi:10' },
      audit: [
        ...actions,
        { ...actions[0], id: id(9), epoch: 0 },
        { ...actions[0], id: id(10), articleId: 'snapi:99' },
      ],
    };
    expect(
      explainNewsArticle(article(10), [], state, now).recentActions.map((action) => action.id),
    ).toEqual([id(8), id(7), id(6), id(5), id(4)]);
  });

  it('replays the same weights, scores, reasons and order after JSON export/import at the stored ranking time', () => {
    let state = createNewsState(now);
    state = recordNewsViewState(state, article(1), now, id(1));
    state = setNewsVoteState(state, article(1), 'like', now, id(2));
    state = setNewsBookmarkState(state, article(1), true, now, id(3));
    const snapshot = createSnapshot(new Date(now), 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f');
    snapshot.data.newsState = state;
    snapshot.data.profile.interestCategoryIds = ['science'];
    const restored = validateSnapshot(JSON.parse(JSON.stringify(snapshot)), new Date(now));
    const candidates = [article(1), article(2), article(3, ['science'])];
    expect(rankNews(candidates, ['science'], state, state.lastRankingAt)).toEqual(
      rankNews(
        candidates,
        restored.data.profile.interestCategoryIds,
        restored.data.newsState,
        restored.data.newsState.lastRankingAt,
      ),
    );
    expect(calculateCategoryWeights(['science'], state)).toEqual(
      calculateCategoryWeights(['science'], restored.data.newsState),
    );
    expect(calculateCategoryWeights([], { ...state, audit: [] })).toEqual(
      calculateCategoryWeights([], state),
    );
    const changedClassification = { ...article(1), categoryIds: ['business'] as NewsCategoryId[] };
    explainNewsArticle(changedClassification, [], state, now);
    expect(state.interactions[0].categoryIdsSnapshot).toEqual(['technology']);
  });
});
