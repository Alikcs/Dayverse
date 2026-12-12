import { CalendarDays, LocateFixed } from 'lucide-react';
import { useId } from 'react';
import { useDay } from '../../app/DayContext';
import { Button } from './Button';

export function DaySelector({
  compact = false,
  onToday,
}: {
  compact?: boolean;
  onToday?: () => void;
}) {
  const { selectedDate, today, selectDate, goToday } = useDay();
  const id = useId();
  const label = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${selectedDate}T12:00:00Z`));
  return (
    <section
      className={`day-selector ${compact ? 'day-selector--compact' : ''}`}
      aria-label="Контекст выбранного дня"
    >
      <div className="day-selector__date">
        <CalendarDays size={21} aria-hidden="true" />
        <div>
          <label htmlFor={id}>Выбранная дата</label>
          <input
            id={id}
            type="date"
            value={selectedDate}
            min="0001-01-01"
            max="9999-12-31"
            onChange={(event) => selectDate(event.target.value)}
          />
        </div>
      </div>
      {!compact && (
        <p className="day-selector__label">
          {label}
          {selectedDate === today && <span>Сегодня</span>}
        </p>
      )}
      <Button variant="secondary" size="small" onClick={onToday ?? goToday}>
        <LocateFixed size={16} aria-hidden="true" />
        Сегодня
      </Button>
    </section>
  );
}
export default DaySelector;
