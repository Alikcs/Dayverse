import { z } from 'zod';
import {
  NEWS_CATEGORIES,
  type ArticleInteraction,
  type NewsAction,
  type NewsArticle,
  type NewsCategoryId,
  type NewsPersonalization,
} from './newsTypes';

export interface CategoryWeight {
  categoryId: NewsCategoryId;
  base: number;
  rawLearned: number;
  learned: number;
  weight: number;
  signalCount: number;
}
export interface NewsCategoryContribution extends CategoryWeight {
  share: number;
  topicContribution: number;
  scoreContribution: number;
}
export interface NewsExplanation {
  articleId: string;
  rankingAt: string;
  categories: NewsCategoryContribution[];
  signal: number;
  topic: number;
  topicContribution: number;
  freshness: number;
  seenPenalty: number;
  score: number;
  exploration: boolean;
  reason: { kind: 'exploration' | 'category' | 'fallback'; categoryId?: NewsCategoryId };
  recentActions: NewsAction[];
}
export interface RankedNewsArticle {
  article: NewsArticle;
  explanation: NewsExplanation;
}
export interface NewsRankingFilters {
  query?: string;
  categoryId?: NewsCategoryId;
  sourceName?: string;
}

const categoryIds = new Set<string>(NEWS_CATEGORIES.map((item) => item.id));
const instantSchema = z.string().datetime();
const compareStrings = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);
const votePriority = { none: 0, like: 1, dislike: 2 };

function normalizedCategories(values: readonly string[]): NewsCategoryId[] {
  const known = [
    ...new Set((Array.isArray(values) ? values : []).filter((id) => categoryIds.has(id))),
  ].sort(compareStrings);
  return known.length ? (known as NewsCategoryId[]) : ['other'];
}

function instantMs(value: string | null): number | null {
  if (value === null || !instantSchema.safeParse(value).success) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function rankingInstant(value: string): number {
  const instant = instantMs(value);
  if (instant === null) throw new Error('Укажите корректное время расчёта рекомендаций.');
  return instant;
}

/** A signal is the current state of one article, never the number of audit entries. */
export function getArticleSignal(interaction?: ArticleInteraction): number {
  if (!interaction) return 0;
  if (interaction.vote === 'dislike') return -4;
  if (interaction.vote !== 'like' && interaction.vote !== 'none') return 0;
  return (
    (interaction.viewed === true ? 1 : 0) +
    (interaction.vote === 'like' ? 3 : 0) +
    (interaction.bookmarkSignal === true ? 4 : 0)
  );
}

/** Resolve both retained aliases and canonical URLs without mutating persisted identities. */
function identityIndex(state: NewsPersonalization, articles: readonly NewsArticle[]) {
  const parents = new Map<string, string>();
  const root = (id: string): string => {
    if (!parents.has(id)) parents.set(id, id);
    let result = id;
    while (parents.get(result) !== result) result = parents.get(result)!;
    let child = id;
    while (child !== result) {
      const parent = parents.get(child)!;
      parents.set(child, result);
      child = parent;
    }
    return result;
  };
  const unite = (left: string, right: string) => {
    const a = root(left);
    const b = root(right);
    if (a !== b) parents.set(a < b ? b : a, a < b ? a : b);
  };
  for (const [from, to] of Object.entries(state.articleAliases)) unite(from, to);
  const urls = new Map<string, string>();
  for (const item of [
    ...state.interactions.map((interaction) => ({
      id: interaction.articleId,
      canonicalUrl: interaction.canonicalUrl,
    })),
    ...state.savedArticles,
    ...articles,
  ]) {
    root(item.id);
    const previousId = urls.get(item.canonicalUrl);
    if (previousId) unite(previousId, item.id);
    else urls.set(item.canonicalUrl, item.id);
  }
  return root;
}

function currentInteractions(
  state: NewsPersonalization,
  resolve: (id: string) => string,
): ArticleInteraction[] {
  const groups = new Map<string, ArticleInteraction[]>();
  for (const interaction of state.interactions) {
    if (
      interaction.epoch !== state.adaptationEpoch ||
      !['none', 'like', 'dislike'].includes(interaction.vote) ||
      typeof interaction.viewed !== 'boolean' ||
      typeof interaction.bookmarkSignal !== 'boolean'
    )
      continue;
    const id = resolve(interaction.articleId);
    groups.set(id, [...(groups.get(id) ?? []), interaction]);
  }
  return [...groups.entries()]
    .map(([articleId, items]) => {
      const sources = [...items].sort(
        (a, b) =>
          compareStrings(a.articleId, b.articleId) ||
          compareStrings(
            normalizedCategories(a.categoryIdsSnapshot).join('|'),
            normalizedCategories(b.categoryIdsSnapshot).join('|'),
          ),
      );
      const voted = [...sources].sort(
        (a, b) =>
          (instantMs(b.voteUpdatedAt) ?? -Infinity) - (instantMs(a.voteUpdatedAt) ?? -Infinity) ||
          votePriority[b.vote] - votePriority[a.vote],
      )[0];
      return {
        ...sources[0],
        articleId,
        categoryIdsSnapshot: normalizedCategories(sources[0].categoryIdsSnapshot),
        viewed: sources.some((item) => item.viewed),
        bookmarkSignal: sources.some((item) => item.bookmarkSignal),
        vote: voted.vote,
        voteUpdatedAt: voted.voteUpdatedAt,
      };
    })
    .sort((a, b) => compareStrings(a.articleId, b.articleId));
}

function weightsFromInteractions(
  interestIds: readonly string[],
  interactions: ArticleInteraction[],
): CategoryWeight[] {
  const interests = new Set(interestIds);
  return NEWS_CATEGORIES.map(({ id }) => {
    let rawLearned = 0;
    let signalCount = 0;
    for (const interaction of interactions) {
      const categories = normalizedCategories(interaction.categoryIdsSnapshot);
      const signal = getArticleSignal(interaction);
      if (categories.includes(id)) {
        rawLearned += signal / categories.length;
        if (signal !== 0) signalCount += 1;
      }
    }
    const base = id !== 'other' && interests.has(id) ? 3 : 0;
    const learned = Math.max(-8, Math.min(12, rawLearned));
    return { categoryId: id, base, rawLearned, learned, weight: base + learned, signalCount };
  });
}

export function calculateCategoryWeights(
  interestIds: readonly string[],
  state: NewsPersonalization,
): CategoryWeight[] {
  return weightsFromInteractions(interestIds, currentInteractions(state, identityIndex(state, [])));
}

function rankingContext(
  articles: readonly NewsArticle[],
  interestIds: readonly string[],
  state: NewsPersonalization,
) {
  const resolve = identityIndex(state, articles);
  const interactions = currentInteractions(state, resolve);
  return {
    resolve,
    interactions: new Map(interactions.map((item) => [item.articleId, item])),
    weights: new Map(
      weightsFromInteractions(interestIds, interactions).map((item) => [item.categoryId, item]),
    ),
  };
}
type RankingContext = ReturnType<typeof rankingContext>;

function explain(
  article: NewsArticle,
  state: NewsPersonalization,
  rankingAt: string,
  rankingMs: number,
  context: RankingContext,
): NewsExplanation {
  const articleId = context.resolve(article.id);
  const interaction = context.interactions.get(articleId);
  const categories = normalizedCategories(article.categoryIds);
  const contributions = categories.map((id) => {
    const weight = context.weights.get(id)!;
    const share = 1 / categories.length;
    return {
      ...weight,
      share,
      topicContribution: share * weight.weight,
      scoreContribution: 6 * share * weight.weight,
    };
  });
  const topic = contributions.reduce((sum, item) => sum + item.topicContribution, 0);
  const topicContribution = 6 * topic;
  const publishedMs = instantMs(article.publishedAt);
  const ageHours = publishedMs === null ? Infinity : (rankingMs - publishedMs) / 3_600_000;
  const freshness = ageHours < 0 ? 0 : 10 * Math.max(0, 1 - ageHours / 168);
  const seenPenalty = interaction?.viewed ? 6 : 0;
  const strongest = contributions
    .filter((item) => item.topicContribution > 0)
    .sort(
      (a, b) =>
        b.topicContribution - a.topicContribution || compareStrings(a.categoryId, b.categoryId),
    )[0];
  return {
    articleId,
    rankingAt,
    categories: contributions,
    signal: getArticleSignal(interaction),
    topic,
    topicContribution,
    freshness,
    seenPenalty,
    score: topicContribution + freshness - seenPenalty,
    exploration: false,
    reason: strongest
      ? { kind: 'category', categoryId: strongest.categoryId }
      : { kind: 'fallback' },
    recentActions: state.audit
      .filter(
        (action) =>
          action.epoch === state.adaptationEpoch && context.resolve(action.articleId) === articleId,
      )
      .slice(-5)
      .reverse(),
  };
}

export function explainNewsArticle(
  article: NewsArticle,
  interestIds: readonly string[],
  state: NewsPersonalization,
  rankingAt: string,
): NewsExplanation {
  return explain(
    article,
    state,
    rankingAt,
    rankingInstant(rankingAt),
    rankingContext([article], interestIds, state),
  );
}

const normalizedText = (value: string) =>
  value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

function filtered(article: NewsArticle, filters: NewsRankingFilters): boolean {
  if (filters.categoryId && !normalizedCategories(article.categoryIds).includes(filters.categoryId))
    return false;
  if (
    filters.sourceName &&
    normalizedText(article.sourceName) !== normalizedText(filters.sourceName)
  )
    return false;
  const query = filters.query ? normalizedText(filters.query) : '';
  return (
    !query ||
    normalizedText(`${article.title} ${article.description} ${article.sourceName}`).includes(query)
  );
}

function uniqueArticles(
  articles: readonly NewsArticle[],
  resolve: (id: string) => string,
): NewsArticle[] {
  const sorted = [...articles].sort(
    (a, b) =>
      compareStrings(a.id, b.id) ||
      (instantMs(b.fetchedAt) ?? 0) - (instantMs(a.fetchedAt) ?? 0) ||
      (instantMs(b.publishedAt) ?? 0) - (instantMs(a.publishedAt) ?? 0) ||
      compareStrings(a.title, b.title) ||
      compareStrings(a.description, b.description) ||
      compareStrings(a.sourceName, b.sourceName) ||
      compareStrings(a.originalUrl, b.originalUrl),
  );
  const unique = new Map<string, NewsArticle>();
  for (const article of sorted) {
    const id = resolve(article.id);
    if (!unique.has(id)) unique.set(id, article);
  }
  return [...unique.values()];
}

export function rankNews(
  articles: readonly NewsArticle[],
  interestIds: readonly string[],
  state: NewsPersonalization,
  rankingAt: string,
  filters: NewsRankingFilters = {},
): RankedNewsArticle[] {
  const rankingMs = rankingInstant(rankingAt);
  const context = rankingContext(articles, interestIds, state);
  const remaining = uniqueArticles(articles, context.resolve)
    .filter(
      (article) =>
        filtered(article, filters) &&
        context.interactions.get(context.resolve(article.id))?.vote !== 'dislike',
    )
    .map((article) => ({
      article,
      explanation: explain(article, state, rankingAt, rankingMs, context),
    }))
    .sort(
      (a, b) =>
        b.explanation.score - a.explanation.score ||
        (instantMs(b.article.publishedAt) ?? 0) - (instantMs(a.article.publishedAt) ?? 0) ||
        compareStrings(a.explanation.articleId, b.explanation.articleId),
    );
  const result: RankedNewsArticle[] = [];
  while (remaining.length) {
    let index = 0;
    if ((result.length + 1) % 5 === 0) {
      const candidate = remaining.findIndex(
        ({ explanation }) =>
          !context.interactions.get(explanation.articleId)?.viewed &&
          explanation.categories.some(
            (category) => category.base === 0 && category.signalCount === 0,
          ) &&
          explanation.categories.every((category) => category.weight >= -2),
      );
      if (candidate !== -1) index = candidate;
      if (candidate !== -1) {
        const selected = remaining[index];
        remaining[index] = {
          ...selected,
          explanation: {
            ...selected.explanation,
            exploration: true,
            reason: { kind: 'exploration' },
          },
        };
      }
    }
    result.push(remaining.splice(index, 1)[0]);
  }
  return result;
}
