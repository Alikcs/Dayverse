import { useState } from 'react';
import { Bookmark, ExternalLink, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { getNewsInteraction, isNewsSaved } from '../../domain/news';
import { NEWS_CATEGORIES, type NewsArticle, type NewsVote } from '../../domain/newsTypes';
import { explainNewsArticle, type NewsExplanation } from '../../domain/recommendations';
import { news as copy } from '../../shared/i18n/news';
import { formatNewsDate } from './newsView';
import { recommendationReason } from './newsExplanation';
import { NewsExplanationDetails } from './NewsExplanationDetails';

export function NewsCard({
  article,
  compact = false,
  explanation,
}: {
  article: NewsArticle;
  compact?: boolean;
  explanation?: NewsExplanation;
}) {
  const { state, recordNewsView, setNewsVote, setNewsBookmark, saving, conflict } = useApp();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const interaction = getNewsInteraction(state.data.newsState, article);
  const vote = interaction?.vote ?? 'none';
  const saved = isNewsSaved(state.data.newsState, article);
  const busy = saving || conflict || pending;
  const reason =
    explanation ??
    explainNewsArticle(
      article,
      state.data.profile.interestCategoryIds,
      state.data.newsState,
      state.data.newsState.lastRankingAt,
    );

  const persist = async (action: () => Promise<void>) => {
    if (busy) return;
    setPending(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.actionFailed);
    } finally {
      setPending(false);
    }
  };
  const changeVote = (next: NewsVote) =>
    persist(() => setNewsVote(article, vote === next ? 'none' : next));

  return (
    <article
      className={`card news-article ${compact ? 'news-article--compact' : ''}`}
      aria-label={article.title}
    >
      <div className="news-article__meta">
        <span className="news-article__source">{article.sourceName}</span>
        {article.publishedAt ? (
          <time
            dateTime={article.publishedAt}
            aria-label={`${copy.dateLabel}: ${formatNewsDate(article.publishedAt, state.data.settings.timeZone)}`}
          >
            {formatNewsDate(article.publishedAt, state.data.settings.timeZone)}
          </time>
        ) : (
          <span>{copy.noDate}</span>
        )}
      </div>
      <h2>{article.title}</h2>
      <p className="news-article__description">{article.description || copy.noDescription}</p>
      <ul className="news-article__categories" aria-label="Категории публикации">
        {article.categoryIds.map((id) => (
          <li key={id}>{NEWS_CATEGORIES.find((category) => category.id === id)?.label ?? id}</li>
        ))}
      </ul>
      <p className="news-article__classification">{copy.classification}</p>
      <p className="news-article__reason">
        <Sparkles size={15} aria-hidden="true" />
        {recommendationReason(reason)}
      </p>
      <div className="news-article__bottom">
        <a
          className="text-link news-article__read"
          href={article.originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${copy.read}: ${article.title}`}
          onClick={() => {
            void recordNewsView(article).catch((failure: unknown) => {
              setError(failure instanceof Error ? failure.message : copy.actionFailed);
            });
          }}
        >
          {copy.read}
          <ExternalLink size={14} aria-hidden="true" />
        </a>
        <div
          className="news-article__actions"
          role="group"
          aria-label={`Действия с публикацией: ${article.title}`}
        >
          <button
            type="button"
            className="news-article__action"
            disabled={busy}
            aria-label={`${copy.like}: ${article.title}`}
            aria-pressed={vote === 'like'}
            onClick={() => void changeVote('like')}
          >
            <ThumbsUp size={15} aria-hidden="true" />
            {copy.like}
          </button>
          <button
            type="button"
            className="news-article__action"
            disabled={busy}
            aria-label={`${copy.dislike}: ${article.title}`}
            aria-pressed={vote === 'dislike'}
            onClick={() => void changeVote('dislike')}
          >
            <ThumbsDown size={15} aria-hidden="true" />
            {copy.dislike}
          </button>
          <button
            type="button"
            className="news-article__action"
            disabled={busy}
            aria-label={`${saved ? copy.unsave : copy.save}: ${article.title}`}
            aria-pressed={saved}
            onClick={() => void persist(() => setNewsBookmark(article, !saved))}
          >
            <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
            {saved ? copy.unsave : copy.save}
          </button>
        </div>
      </div>
      {error && (
        <p className="news-article__error" role="alert">
          {error}
        </p>
      )}
      <NewsExplanationDetails explanation={reason} />
    </article>
  );
}
