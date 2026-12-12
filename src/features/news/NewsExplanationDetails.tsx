import { Link } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import type { NewsExplanation } from '../../domain/recommendations';
import { news as copy } from '../../shared/i18n/news';
import { formatNewsDate } from './newsView';
import {
  newsActionLabel,
  newsCategoryLabel,
  recommendationNumber as number,
} from './newsExplanation';

export function NewsExplanationDetails({ explanation }: { explanation: NewsExplanation }) {
  const { state } = useApp();
  const timeZone = state.data.settings.timeZone;
  return (
    <details className="news-explanation">
      <summary>{copy.explain}</summary>
      <div className="news-explanation__content">
        {explanation.exploration && (
          <p className="news-explanation__exploration">{copy.exploration}</p>
        )}
        <p>{copy.categoryRule}</p>
        <div
          className="news-table-scroll"
          tabIndex={0}
          role="region"
          aria-label={copy.contributions}
        >
          <table className="news-factor-table">
            <caption>{copy.contributions}</caption>
            <thead>
              <tr>
                <th scope="col">Тема</th>
                <th scope="col">B</th>
                <th scope="col">R</th>
                <th scope="col">L</th>
                <th scope="col">W</th>
                <th scope="col">q · доля</th>
                <th scope="col">6 × q × W</th>
              </tr>
            </thead>
            <tbody>
              {explanation.categories.map((category) => (
                <tr key={category.categoryId}>
                  <th scope="row">{newsCategoryLabel(category.categoryId)}</th>
                  <td>{number(category.base)}</td>
                  <td>{number(category.rawLearned)}</td>
                  <td>{number(category.learned)}</td>
                  <td>{number(category.weight)}</td>
                  <td>{number(category.share)}</td>
                  <td>{number(category.scoreContribution)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>{copy.numberHint}</p>
        <p>{copy.signalRule}</p>
        <dl className="news-explanation__factors">
          <div>
            <dt>{copy.ownSignal}</dt>
            <dd>{number(explanation.signal)}</dd>
          </div>
          <div>
            <dt>{copy.topicContribution}</dt>
            <dd>{number(explanation.topicContribution)}</dd>
          </div>
          <div>
            <dt>{copy.freshness}</dt>
            <dd>{number(explanation.freshness)}</dd>
          </div>
          <div>
            <dt>{copy.seenPenalty}</dt>
            <dd>−{number(explanation.seenPenalty)}</dd>
          </div>
          <div>
            <dt>{copy.score}</dt>
            <dd>{number(explanation.score)}</dd>
          </div>
          <div>
            <dt>{copy.rankingAt}</dt>
            <dd>
              <time dateTime={explanation.rankingAt}>
                {formatNewsDate(explanation.rankingAt, timeZone)}
              </time>
            </dd>
          </div>
        </dl>
        <p>{copy.scoreRule}</p>
        <div>
          <h3>{copy.recentActions}</h3>
          {explanation.recentActions.length ? (
            <ul className="news-explanation__actions">
              {explanation.recentActions.map((action) => (
                <li key={action.id}>
                  <span>{newsActionLabel(action)}</span>
                  <time dateTime={action.at}>{formatNewsDate(action.at, timeZone)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p>{copy.noActions}</p>
          )}
        </div>
        <Link className="text-link" to="/news/preferences">
          {copy.preferences}
        </Link>
      </div>
    </details>
  );
}
