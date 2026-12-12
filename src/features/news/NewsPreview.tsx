import { Link } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { useNews } from '../../app/NewsContext';
import { getNewsInteraction } from '../../domain/news';
import { news as copy } from '../../shared/i18n/news';
import { NewsCard } from './NewsCard';
import { NewsSourcePanel } from './NewsSourcePanel';
import { chronologicalArticles } from './newsView';

export function NewsPreview() {
  const source = useNews();
  const { state } = useApp();
  const articles = chronologicalArticles(source.articles)
    .filter((article) => getNewsInteraction(state.data.newsState, article)?.vote !== 'dislike')
    .slice(0, 3);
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
          {articles.map((article) => (
            <NewsCard key={article.canonicalUrl} article={article} compact />
          ))}
        </div>
      )}
      {source.enabled && source.status === 'ready' && articles.length === 0 && (
        <p className="news-source__hint">{copy.empty}</p>
      )}
    </section>
  );
}
