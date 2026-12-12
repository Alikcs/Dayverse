import { Link } from 'react-router-dom';
import { CalendarDays, CircleCheck } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { useDay } from '../../app/DayContext';
import { isHabitScheduled } from '../../domain/habits';
import { Card } from '../../shared/ui/Card';
import { HabitList } from '../habits/HabitList';

export function OverviewAgenda() {
  const { state } = useApp();
  const { selectedDate } = useDay();
  const events = state.data.events
    .filter((event) => event.date === selectedDate)
    .sort(
      (a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.id.localeCompare(b.id),
    );
  const habits = state.data.habits.filter((habit) => isHabitScheduled(habit, selectedDate));
  return (
    <>
      <Card className="overview-agenda">
        <div className="card__kicker">
          <span>События выбранного дня</span>
          <CalendarDays size={18} aria-hidden="true" />
        </div>
        <h2>{events.length ? `В планах: ${events.length}` : 'День открыт для ваших планов'}</h2>
        {events.length ? (
          <ul className="overview-events">
            {events.slice(0, 3).map((event) => (
              <li key={event.id}>
                <time>{event.time ?? 'Весь день'}</time>
                <span>{event.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Добавьте встречу, важную дату или время для себя.</p>
        )}
        <Link className="text-link" to="/calendar">
          Открыть календарь
        </Link>
      </Card>
      <Card className="overview-agenda">
        <div className="card__kicker">
          <span>Ваши привычки</span>
          <CircleCheck size={18} aria-hidden="true" />
        </div>
        <h2>
          {habits.length ? 'Маленькие шаги на выбранный день' : 'Каждый ритм начинается с шага'}
        </h2>
        {!habits.length && (
          <p className="muted">
            {state.data.habits.length
              ? 'На эту дату привычек не запланировано.'
              : 'Добавьте привычку и выберите удобный ритм — все шаги сохранятся здесь.'}
          </p>
        )}
        <HabitList habits={state.data.habits} date={selectedDate} compact limit={3} scheduledOnly />
        <Link className="text-link" to="/habits">
          Все привычки
        </Link>
      </Card>
    </>
  );
}
