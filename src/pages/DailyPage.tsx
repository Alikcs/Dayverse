import { Sparkles } from 'lucide-react';
import { DailyWidgets } from '../features/daily/DailyWidgets';
import { daily } from '../shared/i18n/daily';
import { DaySelector } from '../shared/ui/DaySelector';

export default function DailyPage() {
  return (
    <div className="page daily-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{daily.eyebrow}</p>
          <h1>{daily.title}</h1>
          <p className="page-heading__description">{daily.subtitle}</p>
        </div>
        <span className="page-heading__ornament" aria-hidden="true">
          <Sparkles size={24} strokeWidth={1.3} />
        </span>
      </div>
      <DaySelector />
      <DailyWidgets includeQuote />
    </div>
  );
}
