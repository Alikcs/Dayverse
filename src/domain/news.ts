import { z } from 'zod';
import type {
  ArticleInteraction,
  NewsAction,
  NewsArticle,
  NewsPersonalization,
  NewsVote,
} from './newsTypes';

const instantSchema = z.string().datetime();
const counterSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const idSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9:._-]{0,159}$/)
  .refine((id) => !['__proto__', 'prototype', 'constructor'].includes(id));
const textSchema = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value));
const httpsUrlSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        /^https:\/\/[^/\\]/.test(value) &&
        !value.includes('\\') &&
        url.protocol === 'https:' &&
        url.username === '' &&
        url.password === '' &&
        !/[\s\u0000-\u001f\u007f]/.test(value)
      );
    } catch {
      return false;
    }
  });
const categorySchema = z.enum(['science', 'technology', 'space', 'business', 'other']);
const categoriesSchema = z
  .array(categorySchema)
  .min(1)
  .max(5)
  .refine((items) => new Set(items).size === items.length);
const voteSchema = z.enum(['none', 'like', 'dislike']);
const aliasesSchema = z
  .record(idSchema, idSchema)
  .refine(
    (aliases) =>
      Object.keys(aliases).length <= 10_000 &&
      Object.entries(aliases).every(
        ([from, to]) => from !== to && from > to && !Object.hasOwn(aliases, to),
      ),
    'Ссылки на новости должны вести к одному конечному идентификатору.',
  );

export const newsArticleSchema = z
  .object({
    id: idSchema,
    providerId: z.literal('snapi'),
    providerArticleId: idSchema,
    originalUrl: httpsUrlSchema,
    canonicalUrl: httpsUrlSchema,
    title: textSchema(500),
    description: textSchema(5000),
    publishedAt: instantSchema.nullable(),
    sourceName: textSchema(200),
    categoryIds: categoriesSchema,
    classificationVersion: z.literal(1),
    fetchedAt: instantSchema,
  })
  .strict();

const interactionSchema = z
  .object({
    articleId: idSchema,
    canonicalUrl: httpsUrlSchema,
    categoryIdsSnapshot: categoriesSchema,
    epoch: counterSchema,
    viewed: z.boolean(),
    vote: voteSchema,
    voteUpdatedAt: instantSchema,
    bookmarkSignal: z.boolean(),
    updatedAt: instantSchema,
  })
  .strict();

const actionSchema = z
  .object({
    id: z.string().uuid(),
    articleId: idSchema,
    epoch: counterSchema,
    action: z.enum(['view', 'vote', 'bookmark']),
    previous: z.union([z.boolean(), voteSchema]),
    value: z.union([z.boolean(), voteSchema]),
    at: instantSchema,
  })
  .strict()
  .refine((action) => {
    if (action.previous === action.value) return false;
    if (action.action === 'vote')
      return typeof action.previous === 'string' && typeof action.value === 'string';
    if (action.action === 'view') return action.previous === false && action.value === true;
    return typeof action.previous === 'boolean' && typeof action.value === 'boolean';
  });

const newsStateShapeSchema = z
  .object({
    algorithmVersion: z.literal(1),
    classifierVersion: z.literal(1),
    adaptationEpoch: counterSchema,
    interactions: z.array(interactionSchema).max(5000),
    savedArticles: z.array(newsArticleSchema).max(500),
    articleAliases: aliasesSchema,
    audit: z.array(actionSchema).max(500),
    lastRankingAt: instantSchema,
  })
  .strict();

export const newsStateSchema = newsStateShapeSchema.superRefine((state, context) => {
  const fail = () =>
    context.addIssue({
      code: 'custom',
      message: 'Неверные ссылки или повторы в истории новостей.',
    });
  const interactionKeys = new Set<string>();
  const urlsById = new Map<string, string>();
  const idsByUrl = new Map<string, string>();
  for (const item of [
    ...state.interactions,
    ...state.savedArticles.map((article) => ({
      articleId: article.id,
      canonicalUrl: article.canonicalUrl,
    })),
  ]) {
    if (
      Object.hasOwn(state.articleAliases, item.articleId) ||
      (urlsById.has(item.articleId) && urlsById.get(item.articleId) !== item.canonicalUrl) ||
      (idsByUrl.has(item.canonicalUrl) && idsByUrl.get(item.canonicalUrl) !== item.articleId)
    )
      fail();
    urlsById.set(item.articleId, item.canonicalUrl);
    idsByUrl.set(item.canonicalUrl, item.articleId);
  }
  const savedIds = new Set<string>();
  for (const article of state.savedArticles) {
    if (savedIds.has(article.id)) fail();
    savedIds.add(article.id);
  }
  for (const interaction of state.interactions) {
    const key = `${interaction.epoch}|${interaction.articleId}`;
    if (
      interactionKeys.has(key) ||
      interaction.epoch > state.adaptationEpoch ||
      (interaction.epoch === state.adaptationEpoch &&
        interaction.bookmarkSignal &&
        !savedIds.has(interaction.articleId))
    )
      fail();
    interactionKeys.add(key);
  }
  const auditIds = new Set<string>();
  for (const action of state.audit) {
    if (
      auditIds.has(action.id) ||
      action.epoch > state.adaptationEpoch ||
      !interactionKeys.has(`${action.epoch}|${action.articleId}`)
    )
      fail();
    auditIds.add(action.id);
  }
});

export const INITIAL_VOTE_UPDATED_AT = '1970-01-01T00:00:00.000Z';

export function createNewsState(now: string): NewsPersonalization {
  if (!instantSchema.safeParse(now).success) throw new Error('Некорректное время новостной ленты.');
  return {
    algorithmVersion: 1,
    classifierVersion: 1,
    adaptationEpoch: 0,
    interactions: [],
    savedArticles: [],
    articleAliases: {},
    audit: [],
    lastRankingAt: now,
  };
}

function resolveId(state: NewsPersonalization, id: string): string {
  return Object.hasOwn(state.articleAliases, id) ? state.articleAliases[id] : id;
}

export function getNewsInteraction(
  state: NewsPersonalization,
  article: NewsArticle | string,
): ArticleInteraction | undefined {
  const id = resolveId(state, typeof article === 'string' ? article : article.id);
  return state.interactions.find(
    (item) =>
      item.epoch === state.adaptationEpoch &&
      (item.articleId === id ||
        (typeof article !== 'string' && item.canonicalUrl === article.canonicalUrl)),
  );
}

export function isNewsSaved(state: NewsPersonalization, article: NewsArticle): boolean {
  const id = resolveId(state, article.id);
  return state.savedArticles.some(
    (item) => item.id === id || item.canonicalUrl === article.canonicalUrl,
  );
}

function assertState(state: NewsPersonalization): void {
  if (!newsStateSchema.safeParse(state).success)
    throw new Error('Проверьте сохранённую историю новостей.');
}

function unchangedOrValidated(
  previous: NewsPersonalization,
  next: NewsPersonalization,
): NewsPersonalization {
  assertState(next);
  if (JSON.stringify(previous) === JSON.stringify(next)) return previous;
  return next;
}

const compareIds = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0);
const votePriority: Record<NewsVote, number> = { none: 0, like: 1, dislike: 2 };
const latestInstant = (left: string, right: string) =>
  Date.parse(left) >= Date.parse(right) ? left : right;

/** Reconcile IDs across feed/cache cycles using both aliases and retained canonical URLs. */
export function registerNewsFeedState(
  state: NewsPersonalization,
  articles: NewsArticle[],
  aliases: Record<string, string>,
  rankingAt: string,
): NewsPersonalization {
  // Reconciliation can merge structurally valid duplicate records; persisted output must be canonical.
  if (!newsStateShapeSchema.safeParse(state).success)
    throw new Error('Проверьте сохранённую историю новостей.');
  const parsedArticles = z.array(newsArticleSchema).max(5000).safeParse(articles);
  if (!parsedArticles.success || !instantSchema.safeParse(rankingAt).success)
    throw new Error('Проверьте данные новостной ленты.');
  // Incoming chains are accepted and flattened below, but cycles and self aliases are rejected.
  const incomingAliases = z.record(idSchema, idSchema).safeParse(aliases);
  if (!incomingAliases.success || Object.keys(aliases).length > 10_000)
    throw new Error('Проверьте ссылки на новости.');
  const checked = new Set<string>();
  for (const source of Object.keys(aliases)) {
    const visited = new Set<string>();
    let target = source;
    while (Object.hasOwn(aliases, target) && !checked.has(target)) {
      if (visited.has(target)) throw new Error('Ссылки на новости содержат цикл.');
      visited.add(target);
      target = aliases[target];
    }
    for (const id of visited) checked.add(id);
  }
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
  for (const [from, to] of [...Object.entries(state.articleAliases), ...Object.entries(aliases)])
    unite(from, to);
  const byUrl = new Map<string, string>();
  const knownArticles = [
    ...state.interactions.map((item) => ({ id: item.articleId, canonicalUrl: item.canonicalUrl })),
    ...state.savedArticles,
    ...parsedArticles.data,
  ];
  const urlBySourceId = new Map<string, string>();
  for (const article of knownArticles) {
    const previousUrl = urlBySourceId.get(article.id);
    if (previousUrl && previousUrl !== article.canonicalUrl)
      throw new Error('Один идентификатор новости содержит разные ссылки.');
    urlBySourceId.set(article.id, article.canonicalUrl);
    root(article.id);
    const previousId = byUrl.get(article.canonicalUrl);
    if (previousId) unite(previousId, article.id);
    else byUrl.set(article.canonicalUrl, article.id);
  }
  const urlsByRoot = new Map<string, string>();
  for (const article of knownArticles) {
    const id = root(article.id);
    const previousUrl = urlsByRoot.get(id);
    if (previousUrl && previousUrl !== article.canonicalUrl)
      throw new Error('Объединяемые новости содержат разные ссылки.');
    urlsByRoot.set(id, article.canonicalUrl);
  }
  const flatAliases = Object.fromEntries(
    [...parents.keys()]
      .sort(compareIds)
      .filter((id) => root(id) !== id)
      .map((id) => [id, root(id)]),
  );
  const grouped = new Map<string, ArticleInteraction[]>();
  for (const interaction of state.interactions) {
    const key = `${interaction.epoch}|${root(interaction.articleId)}`;
    grouped.set(key, [...(grouped.get(key) ?? []), interaction]);
  }
  const interactions = [...grouped.values()].map((items) => {
    const sources = [...items].sort((a, b) => compareIds(a.articleId, b.articleId));
    const vote = [...sources].sort(
      (a, b) =>
        Date.parse(b.voteUpdatedAt) - Date.parse(a.voteUpdatedAt) ||
        votePriority[b.vote] - votePriority[a.vote],
    )[0];
    return {
      ...sources[0],
      articleId: root(sources[0].articleId),
      viewed: sources.some((item) => item.viewed),
      bookmarkSignal: sources.some((item) => item.bookmarkSignal),
      vote: vote.vote,
      voteUpdatedAt: vote.voteUpdatedAt,
      updatedAt: sources.reduce(
        (latest, item) => latestInstant(latest, item.updatedAt),
        sources[0].updatedAt,
      ),
    };
  });
  const savedById = new Map<string, { sourceId: string; article: NewsArticle }>();
  for (const article of state.savedArticles) {
    const id = root(article.id);
    const previous = savedById.get(id);
    if (!previous || article.id < previous.sourceId)
      savedById.set(id, {
        sourceId: article.id,
        article: article.id === id ? article : { ...article, id },
      });
  }
  return unchangedOrValidated(state, {
    ...state,
    articleAliases: flatAliases,
    interactions,
    savedArticles: [...savedById.values()].map((item) => item.article),
    audit: state.audit.map((action) =>
      action.articleId === root(action.articleId)
        ? action
        : { ...action, articleId: root(action.articleId) },
    ),
    lastRankingAt: rankingAt,
  });
}

function initializeInteraction(
  state: NewsPersonalization,
  article: NewsArticle,
  now: string,
): ArticleInteraction {
  return {
    articleId: resolveId(state, article.id),
    canonicalUrl: article.canonicalUrl,
    categoryIdsSnapshot: [...article.categoryIds],
    epoch: state.adaptationEpoch,
    viewed: false,
    vote: 'none',
    voteUpdatedAt: INITIAL_VOTE_UPDATED_AT,
    bookmarkSignal: false,
    updatedAt: now,
  };
}

function commitAction(
  state: NewsPersonalization,
  interaction: ArticleInteraction,
  action: NewsAction,
  savedArticles = state.savedArticles,
): NewsPersonalization {
  const previous = getNewsInteraction(state, interaction.articleId);
  return unchangedOrValidated(state, {
    ...state,
    interactions: previous
      ? state.interactions.map((item) => (item === previous ? interaction : item))
      : [...state.interactions, interaction],
    savedArticles,
    audit: [...state.audit, action].slice(-500),
  });
}

function assertAction(now: string, actionId: string): void {
  if (!instantSchema.safeParse(now).success || !z.string().uuid().safeParse(actionId).success)
    throw new Error('Некорректные данные действия с новостью.');
}

export function recordNewsViewState(
  original: NewsPersonalization,
  article: NewsArticle,
  now: string,
  actionId: string,
): NewsPersonalization {
  assertAction(now, actionId);
  const state = registerNewsFeedState(original, [article], {}, original.lastRankingAt);
  const previous = getNewsInteraction(state, article);
  if (previous?.viewed) return state;
  const interaction = {
    ...(previous ?? initializeInteraction(state, article, now)),
    viewed: true,
    updatedAt: now,
  };
  return commitAction(state, interaction, {
    id: actionId,
    articleId: interaction.articleId,
    epoch: state.adaptationEpoch,
    action: 'view',
    previous: false,
    value: true,
    at: now,
  });
}

export function setNewsVoteState(
  original: NewsPersonalization,
  article: NewsArticle | string,
  vote: NewsVote,
  now: string,
  actionId: string,
): NewsPersonalization {
  assertAction(now, actionId);
  if (!voteSchema.safeParse(vote).success) throw new Error('Выберите известную оценку новости.');
  const state =
    typeof article === 'string'
      ? original
      : registerNewsFeedState(original, [article], {}, original.lastRankingAt);
  assertState(state);
  const previous = getNewsInteraction(state, article);
  if (!previous && typeof article === 'string')
    throw new Error('Сохранённое действие с новостью не найдено.');
  if ((previous?.vote ?? 'none') === vote) return state;
  const interaction = {
    ...(previous ?? initializeInteraction(state, article as NewsArticle, now)),
    vote,
    voteUpdatedAt: now,
    updatedAt: now,
  };
  return commitAction(state, interaction, {
    id: actionId,
    articleId: interaction.articleId,
    epoch: state.adaptationEpoch,
    action: 'vote',
    previous: previous?.vote ?? 'none',
    value: vote,
    at: now,
  });
}

export function setNewsBookmarkState(
  original: NewsPersonalization,
  article: NewsArticle,
  saved: boolean,
  now: string,
  actionId: string,
): NewsPersonalization {
  assertAction(now, actionId);
  if (typeof saved !== 'boolean') throw new Error('Проверьте состояние закладки.');
  const state = registerNewsFeedState(original, [article], {}, original.lastRankingAt);
  const wasSaved = isNewsSaved(state, article);
  if (wasSaved === saved) return state;
  const previous = getNewsInteraction(state, article);
  const interaction = {
    ...(previous ?? initializeInteraction(state, article, now)),
    bookmarkSignal: saved,
    updatedAt: now,
  };
  const snapshot = newsArticleSchema.parse(article);
  return commitAction(
    state,
    interaction,
    {
      id: actionId,
      articleId: interaction.articleId,
      epoch: state.adaptationEpoch,
      action: 'bookmark',
      previous: wasSaved,
      value: saved,
      at: now,
    },
    saved
      ? [...state.savedArticles, { ...snapshot, id: interaction.articleId }]
      : state.savedArticles.filter((item) => item.id !== interaction.articleId),
  );
}

export function resetNewsAdaptationState(state: NewsPersonalization): NewsPersonalization {
  assertState(state);
  const adaptationEpoch = state.adaptationEpoch + 1;
  if (!Number.isSafeInteger(adaptationEpoch))
    throw new Error('Достигнут предел сбросов адаптации.');
  return { ...state, adaptationEpoch, interactions: [], audit: [] };
}
