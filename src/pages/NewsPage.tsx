import { useId, useState, type KeyboardEvent } from 'react';
import { Bookmark, Newspaper, Search, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../app/AppContext';
import { useNews } from '../app/NewsContext';
import { getNewsInteraction, isNewsSaved } from '../domain/news';
import { NEWS_CATEGORIES, type NewsCategoryId } from '../domain/newsTypes';
import { explainNewsArticle, rankNews } from '../domain/recommendations';
import { NewsCard } from '../features/news/NewsCard';
import { NewsSourcePanel } from '../features/news/NewsSourcePanel';
import { chronologicalArticles } from '../features/news/newsView';
import { news as copy } from '../shared/i18n/news';
import { Button } from '../shared/ui/Button';
import { Card } from '../shared/ui/Card';

const TABS = ['feed', 'saved', 'hidden'] as const;
type NewsTab = (typeof TABS)[number];

export default function NewsPage() {
  const { state } = useApp();
  const source = useNews();
  const [tab, setTab] = useState<NewsTab>('feed');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const id = useId();
  const rankingAt = state.data.newsState.lastRankingAt;
  const interests = state.data.profile.interestCategoryIds;
  const allArticles = chronologicalArticles([
    ...source.articles,
    ...state.data.newsState.savedArticles,
  ]);
  const savedArticles = allArticles.filter((article) => isNewsSaved(state.data.newsState, article));
  const hiddenArticles = allArticles.filter(
    (article) => getNewsInteraction(state.data.newsState, article)?.vote === 'dislike',
  );
  const unfiltered = tab === 'saved' ? savedArticles : hiddenArticles;
  const normalizeSearch = (value: string) =>
    value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const normalizedQuery = normalizeSearch(query);
  const filteredOther = unfiltered.filter(
    (article) =>
      (category === 'all' ||
        article.categoryIds.includes(category as (typeof article.categoryIds)[number])) &&
      (!normalizedQuery ||
        normalizeSearch(`${article.title} ${article.description} ${article.sourceName}`).includes(
          normalizedQuery,
        )),
  );
  const articles =
    tab === 'feed'
      ? rankNews(source.articles, interests, state.data.newsState, rankingAt, {
          query,
          categoryId: category === 'all' ? undefined : (category as NewsCategoryId),
        })
      : filteredOther.map((article) => ({
          article,
          explanation: explainNewsArticle(article, interests, state.data.newsState, rankingAt),
        }));
  const filtered = Boolean(query.trim()) || category !== 'all';
  const resetFilters = () => {
    setQuery('');
    setCategory('all');
  };
  const moveTab = (event: KeyboardEvent<HTMLButtonElement>, current: NewsTab) => {
    const index = TABS.indexOf(current);
    const next =
      event.key === 'ArrowRight'
        ? TABS[(index + 1) % TABS.length]
        : event.key === 'ArrowLeft'
          ? TABS[(index + TABS.length - 1) % TABS.length]
          : event.key === 'Home'
            ? TABS[0]
            : event.key === 'End'
              ? TABS[TABS.length - 1]
              : null;
    if (!next) return;
    event.preventDefault();
    setTab(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  };

  return (
    <div className="page news-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1>{copy.title}</h1>
          <p className="page-heading__description">{copy.subtitle}</p>
        </div>
        <span className="page-heading__ornament" aria-hidden="true">
          <Newspaper size={24} strokeWidth={1.3} />
        </span>
      </div>
      <Link className="text-link" to="/news/preferences">
        {copy.preferences}
      </Link>
      <div className="news-stack">
        <NewsSourcePanel />
        <div className="news-tabs" role="tablist" aria-label="Разделы новостей">
          {TABS.map((item) => (
            <button
              type="button"
              role="tab"
              key={item}
              id={`${id}-tab-${item}`}
              aria-selected={tab === item}
              aria-controls={`${id}-panel`}
              tabIndex={tab === item ? 0 : -1}
              onClick={() => setTab(item)}
              onKeyDown={(event) => moveTab(event, item)}
            >
              {copy.tabs[item]}
            </button>
          ))}
        </div>
        <Card className="news-filters" aria-label="Фильтры новостей">
          <div>
            <label htmlFor={`${id}-search`}>{copy.search}</label>
            <input
              id={`${id}-search`}
              type="search"
              value={query}
              placeholder={copy.searchPlaceholder}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`${id}-category`}>{copy.category}</label>
            <select
              id={`${id}-category`}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">{copy.allCategories}</option>
              {NEWS_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <Button variant="secondary" disabled={!filtered} onClick={resetFilters}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            {copy.resetFilters}
          </Button>
        </Card>
        <section id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`}>
          <div className="news-list-meta">
            <span>{copy.resultCount(articles.length)}</span>
            {tab === 'feed' && <span>{copy.recommendedOrder}</span>}
          </div>
          {articles.length > 0 ? (
            <div className="news-list">
              {articles.map(({ article, explanation }) => (
                <NewsCard key={article.canonicalUrl} article={article} explanation={explanation} />
              ))}
            </div>
          ) : source.status === 'loading' && tab === 'feed' ? null : (
            <Card className="news-empty">
              {filtered ? (
                <Search size={31} strokeWidth={1.3} aria-hidden="true" />
              ) : tab === 'saved' ? (
                <Bookmark size={31} strokeWidth={1.3} aria-hidden="true" />
              ) : (
                <Newspaper size={31} strokeWidth={1.3} aria-hidden="true" />
              )}
              <h2>
                {filtered
                  ? copy.noResults
                  : tab === 'saved'
                    ? copy.savedEmpty
                    : tab === 'hidden'
                      ? copy.hiddenEmpty
                      : source.status === 'error'
                        ? copy.unavailable
                        : source.enabled
                          ? copy.empty
                          : copy.notConnected}
              </h2>
              <p>
                {filtered
                  ? copy.noResultsHint
                  : tab === 'saved'
                    ? copy.savedHint
                    : tab === 'hidden'
                      ? copy.hiddenHint
                      : source.status === 'error'
                        ? copy.unavailableHint
                        : source.enabled
                          ? copy.emptyHint
                          : copy.offHint}
              </p>
            </Card>
          )}
          {tab === 'feed' && hiddenArticles.length > 0 && (
            <p className="news-source__hint">{copy.feedHidden}</p>
          )}
        </section>
      </div>
    </div>
  );
}
