import { Link } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { useNews } from '../../app/NewsContext';
import { rankNews } from '../../domain/recommendations';
import { news as copy } from '../../shared/i18n/news';
import { NewsCard } from './NewsCard';
import { NewsSourcePanel } from './NewsSourcePanel';

export function NewsPreview() {
  const source = useNews();
  const { state } = useApp();
  const articles = rankNews(
    source.articles,
    state.data.profile.interestCategoryIds,
    state.data.newsState,
    state.data.newsState.lastRankingAt,
  ).slice(0, 3);
  return (
    <section className="news-preview" aria-label="Последние новости">
      <div className="news-preview__heading">
        <h2>{copy.previewTitle}</h2>
        <Link className="text-link" to="/news">
          {copy.allNews}
        </Link>
      </div>
      <NewsSourcePanel compact />
      {articles.length > 0 && (
        <div className="news-preview__grid">
          {articles.map(({ article, explanation }) => (
            <NewsCard
              key={article.canonicalUrl}
              article={article}
              explanation={explanation}
              compact
            />
          ))}
        </div>
      )}
      {source.enabled && source.status === 'ready' && articles.length === 0 && (
        <p className="news-source__hint">{copy.empty}</p>
      )}
    </section>
  );
}
