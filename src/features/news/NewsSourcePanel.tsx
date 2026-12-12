import { useState } from 'react';
import { Globe2, Radio, RefreshCw } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { useNews } from '../../app/NewsContext';
import { news as copy } from '../../shared/i18n/news';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { Notice } from '../../shared/ui/Notice';
import { formatNewsDate } from './newsView';

export function NewsSourcePanel({ compact = false }: { compact?: boolean }) {
  const source = useNews();
  const { state, saving, conflict } = useApp();
  const [pending, setPending] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const busy = saving || conflict || pending || source.refreshing;
  const error = source.error ?? localError;
  const run = async (action: () => void | Promise<void>) => {
    if (saving || conflict || pending) return;
    setPending(true);
    setLocalError(null);
    try {
      await action();
    } catch (failure) {
      setLocalError(failure instanceof Error ? failure.message : copy.failed);
    } finally {
      setPending(false);
    }
  };
  const stop = () => {
    setLocalError(null);
    try {
      source.disable();
    } catch (failure) {
      setLocalError(failure instanceof Error ? failure.message : copy.failed);
    }
  };
  return (
    <Card className="news-source" aria-label="Источник новостей">
      <div className="news-source__heading">
        {source.enabled ? (
          <Radio size={23} strokeWidth={1.5} aria-hidden="true" />
        ) : (
          <Globe2 size={25} strokeWidth={1.5} aria-hidden="true" />
        )}
        <h2>{source.enabled ? copy.source : copy.consentTitle}</h2>
      </div>
      {!source.enabled && (
        <p className="news-source__body">{compact ? copy.compactConsentBody : copy.consentBody}</p>
      )}
      {(!compact || source.enabled) && <p className="news-source__hint">{copy.coverage}</p>}
      {!source.enabled && !compact && <p className="news-source__hint">{copy.consentHint}</p>}
      {source.status === 'loading' && (
        <p className="news-source__loading" role="status">
          {copy.loading}
        </p>
      )}
      {source.refreshing && source.status !== 'loading' && (
        <p className="news-source__loading" role="status">
          {copy.refreshing}
        </p>
      )}
      {source.status === 'stale' && !source.refreshing && (
        <Notice variant="info">{copy.stale}</Notice>
      )}
      {error && (
        <p className="news-source__error" role="alert">
          {error}
        </p>
      )}
      {source.cacheError && (
        <p className="news-source__error" role="status">
          Кеш новостей недоступен: {source.cacheError}
        </p>
      )}
      <div className="news-source__status">
        {!source.enabled && <span>{copy.disabled}</span>}
        {source.fetchedAt && (
          <span>
            {source.fromCache || source.status === 'stale' || !source.enabled
              ? copy.cached
              : copy.fetched}{' '}
            ·{' '}
            <time dateTime={source.fetchedAt}>
              {formatNewsDate(source.fetchedAt, state.data.settings.timeZone)}
            </time>
          </span>
        )}
      </div>
      <div className="news-source__actions">
        {source.enabled ? (
          <>
            <Button
              variant="secondary"
              disabled={busy || !source.canRefresh}
              onClick={() => void run(source.refresh)}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {source.refreshing
                ? copy.refreshing
                : source.status === 'error' || source.status === 'stale'
                  ? copy.retry
                  : copy.refresh}
            </Button>
            <Button variant="ghost" disabled={saving || conflict} onClick={stop}>
              {copy.disable}
            </Button>
          </>
        ) : (
          <Button disabled={busy} onClick={() => void run(source.enable)}>
            {copy.enable}
          </Button>
        )}
        {(source.fetchedAt || source.cacheError) && (
          <Button variant="ghost" disabled={busy} onClick={() => void run(source.clearCache)}>
            {copy.clearCache}
          </Button>
        )}
      </div>
      {source.enabled && !source.canRefresh && !source.refreshing && (
        <p className="news-source__hint">{copy.cooldown}</p>
      )}
      {!source.enabled && <p className="news-source__hint">{copy.source}</p>}
    </Card>
  );
}
