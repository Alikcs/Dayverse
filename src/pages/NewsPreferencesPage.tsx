import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useNews } from '../app/NewsContext';
import { INTERESTS } from '../domain/profile';
import { calculateCategoryWeights } from '../domain/recommendations';
import {
  newsActionLabel,
  newsCategoryLabel,
  recommendationNumber as number,
} from '../features/news/newsExplanation';
import { chronologicalArticles, formatNewsDate } from '../features/news/newsView';
import { news as copy } from '../shared/i18n/news';
import { Button } from '../shared/ui/Button';
import { Card } from '../shared/ui/Card';
import { Dialog } from '../shared/ui/Dialog';
import { Notice } from '../shared/ui/Notice';

const COVERED_INTERESTS = new Set(['science', 'technology', 'space', 'business']);

export default function NewsPreferencesPage() {
  const { state, saving, conflict, setNewsVote, resetNewsAdaptation } = useApp();
  const source = useNews();
  const [resetOpen, setResetOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ratingsLimit, setRatingsLimit] = useState(50);
  const [journalLimit, setJournalLimit] = useState(50);
  const newsState = state.data.newsState;
  const interests = state.data.profile.interestCategoryIds;
  const timeZone = state.data.settings.timeZone;
  const weights = calculateCategoryWeights(interests, newsState);
  const uncovered = INTERESTS.filter(
    (interest) => interests.includes(interest.id) && !COVERED_INTERESTS.has(interest.id),
  );
  const articles = chronologicalArticles([...source.articles, ...newsState.savedArticles]);
  const articleByUrl = new Map(articles.map((article) => [article.canonicalUrl, article]));
  const ratings = newsState.interactions
    .filter((item) => item.epoch === newsState.adaptationEpoch && item.vote !== 'none')
    .sort(
      (left, right) =>
        Date.parse(right.voteUpdatedAt) - Date.parse(left.voteUpdatedAt) ||
        (left.articleId < right.articleId ? -1 : left.articleId > right.articleId ? 1 : 0),
    );
  const journal = [...newsState.audit].sort(
    (left, right) =>
      Date.parse(right.at) - Date.parse(left.at) ||
      (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
  );
  const busy = saving || conflict || pending !== null;

  const undoVote = async (id: string) => {
    if (busy) return;
    setPending(id);
    setError(null);
    setNotice(null);
    try {
      await setNewsVote(id, 'none');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.actionFailed);
    } finally {
      setPending(null);
    }
  };
  const reset = async () => {
    if (busy) return;
    setPending('reset');
    setError(null);
    setNotice(null);
    try {
      await resetNewsAdaptation();
      setResetOpen(false);
      setNotice(copy.resetSuccess);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.resetFailed);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="page news-preferences">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Прозрачная адаптация</p>
          <h1>{copy.preferences}</h1>
          <p className="page-heading__description">{copy.preferencesSubtitle}</p>
        </div>
        <span className="page-heading__ornament" aria-hidden="true">
          <SlidersHorizontal size={24} strokeWidth={1.3} />
        </span>
      </div>
      <Link className="text-link" to="/news">
        <ArrowLeft size={16} aria-hidden="true" />
        {copy.back}
      </Link>
      <div className="news-stack">
        {error && (
          <Notice variant="error" onDismiss={() => setError(null)}>
            {error}
          </Notice>
        )}
        {notice && (
          <Notice variant="success" onDismiss={() => setNotice(null)}>
            {notice}
          </Notice>
        )}
        <Card className="news-preferences__card" aria-label={copy.weightCaption}>
          <h2>{copy.weightCaption}</h2>
          <p>
            Алгоритм v{newsState.algorithmVersion} · правила категорий v
            {newsState.classifierVersion}. Числа округлены только для отображения.
          </p>
          <div
            className="news-table-scroll"
            tabIndex={0}
            role="region"
            aria-label="Таблица весов тем"
          >
            <table className="news-factor-table">
              <caption>{copy.weightCaption}</caption>
              <thead>
                <tr>
                  <th scope="col">Тема</th>
                  <th scope="col">B · интересы</th>
                  <th scope="col">R · сигналы</th>
                  <th scope="col">L · с ограничением</th>
                  <th scope="col">W · итог</th>
                  <th scope="col">N · статьи</th>
                </tr>
              </thead>
              <tbody>
                {weights.map((weight) => (
                  <tr key={weight.categoryId}>
                    <th scope="row">{newsCategoryLabel(weight.categoryId)}</th>
                    <td>{number(weight.base)}</td>
                    <td>{number(weight.rawLearned)}</td>
                    <td>{number(weight.learned)}</td>
                    <td>{number(weight.weight)}</td>
                    <td>{weight.signalCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="news-preferences__rules">
            <summary>Как считается порядок</summary>
            <p>{copy.categoryRule}</p>
            <p>{copy.signalRule}</p>
            <p>{copy.scoreRule}</p>
            <p>
              N — число статей с ненулевым сигналом по теме. Каждая пятая позиция может знакомить с
              темой без ваших прежних сигналов; фильтры при этом сохраняются.
            </p>
            <p>
              Время расчёта последней ленты:{' '}
              <time dateTime={newsState.lastRankingAt}>
                {formatNewsDate(newsState.lastRankingAt, timeZone)}
              </time>
              . Без обновления источника используется прежнее время.
            </p>
          </details>
        </Card>
        <Card className="news-preferences__card" aria-label={copy.coverageTitle}>
          <h2>{copy.coverageTitle}</h2>
          <p>
            {interests.length === 0
              ? copy.noInterests
              : uncovered.length
                ? copy.uncovered
                : copy.coveredOnly}
          </p>
          {uncovered.length > 0 && (
            <ul className="news-preferences__coverage">
              {uncovered.map((interest) => (
                <li key={interest.id}>{interest.label}</li>
              ))}
            </ul>
          )}
          <Link className="text-link" to="/profile">
            {copy.editInterests}
          </Link>
        </Card>
        <Card className="news-preferences__card" aria-label={copy.ratings}>
          <h2>{copy.ratings}</h2>
          <p>{copy.ratingsHint}</p>
          {ratings.length ? (
            <ul className="news-preferences__history">
              {ratings.slice(0, ratingsLimit).map((rating) => {
                const article = articleByUrl.get(rating.canonicalUrl);
                return (
                  <li className="news-history-item" key={rating.articleId}>
                    <h3>{article?.title ?? rating.canonicalUrl}</h3>
                    {!article && <p>{copy.unavailableArticle}</p>}
                    <p>{rating.categoryIdsSnapshot.map(newsCategoryLabel).join(' · ')}</p>
                    <div className="news-history-item__bottom">
                      <span className="news-history-item__vote">
                        {rating.vote === 'like' ? copy.like : copy.dislike}
                      </span>
                      <time dateTime={rating.voteUpdatedAt}>
                        {formatNewsDate(rating.voteUpdatedAt, timeZone)}
                      </time>
                    </div>
                    <Button
                      variant="secondary"
                      size="small"
                      disabled={busy}
                      aria-label={`${copy.undoVote}: ${rating.articleId}`}
                      onClick={() => void undoVote(rating.articleId)}
                    >
                      {copy.undoVote}
                    </Button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>{copy.noRatings}</p>
          )}
          {ratings.length > ratingsLimit && (
            <Button
              variant="secondary"
              size="small"
              onClick={() => setRatingsLimit((value) => value + 50)}
              aria-label="Показать ещё оценки"
            >
              {copy.showMore}
            </Button>
          )}
        </Card>
        <Card className="news-preferences__card" aria-label={copy.journal}>
          <h2>{copy.journal}</h2>
          <p>{copy.journalHint}</p>
          {journal.length ? (
            <ul className="news-preferences__history">
              {journal.slice(0, journalLimit).map((action) => (
                <li className="news-journal-item" key={action.id}>
                  <div>
                    <strong>{newsActionLabel(action)}</strong>
                    <p>
                      {articleByUrl.get(
                        newsState.interactions.find((item) => item.articleId === action.articleId)
                          ?.canonicalUrl ?? '',
                      )?.title ?? action.articleId}
                    </p>
                  </div>
                  <time dateTime={action.at}>{formatNewsDate(action.at, timeZone)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p>{copy.journalEmpty}</p>
          )}
          {journal.length > journalLimit && (
            <Button
              variant="secondary"
              size="small"
              onClick={() => setJournalLimit((value) => value + 50)}
              aria-label="Показать ещё действия журнала"
            >
              {copy.showMore}
            </Button>
          )}
        </Card>
        <Card className="news-preferences__card" aria-label="Сброс адаптации">
          <h2>{copy.reset}</h2>
          <p>{copy.resetBody}.</p>
          <p>{copy.resetBookmarkHint}</p>
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setError(null);
              setResetOpen(true);
            }}
          >
            <RotateCcw size={17} aria-hidden="true" />
            {copy.reset}
          </Button>
        </Card>
      </div>
      <Dialog open={resetOpen} onClose={() => setResetOpen(false)} title={copy.reset}>
        <p className="news-reset-body">{copy.resetBody}</p>
        <p className="news-reset-hint">{copy.resetBookmarkHint}</p>
        {error && (
          <p className="news-article__error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button variant="secondary" disabled={busy} onClick={() => setResetOpen(false)}>
            {copy.resetCancel}
          </Button>
          <Button disabled={busy} onClick={() => void reset()}>
            {copy.resetConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
