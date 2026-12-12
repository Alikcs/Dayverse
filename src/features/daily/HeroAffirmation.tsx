import { useApp } from '../../app/AppContext';
import { useDay } from '../../app/DayContext';
import { getQuote } from '../../domain/daily';
import { daily } from '../../shared/i18n/daily';

export function HeroAffirmation() {
  const { state } = useApp();
  const { selectedDate } = useDay();
  const result = state.data.dailyResults.find((item) => item.date === selectedDate);
  const quote = result ? getQuote(result.quoteId) : undefined;

  if (!quote) return null;
  return (
    <div className="hero-affirmation">
      <span>{daily.quote.title}</span>
      <p>«{quote.text}»</p>
      <small>Для настроения и размышления</small>
    </div>
  );
}
