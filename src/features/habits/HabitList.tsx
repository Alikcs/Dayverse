import { useId } from 'react';
import { Flame, Info, Pencil, Trash2 } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { useDay } from '../../app/DayContext';
import {
  getHabitSchedule,
  getHabitStats,
  isHabitCompleted,
  isHabitScheduled,
  type Habit,
} from '../../domain/habits';
import { calendarHabits as copy } from '../../shared/i18n/calendarHabits';
import { formatLocalDate } from '../calendar/dateFormat';

export interface HabitListProps {
  habits: Habit[];
  date: string;
  compact?: boolean;
  limit?: number;
  scheduledOnly?: boolean;
  onEdit?: (habit: Habit) => void;
  onDelete?: (habit: Habit) => void;
}

export function HabitList({
  habits,
  date,
  compact = false,
  limit,
  scheduledOnly = true,
  onEdit,
  onDelete,
}: HabitListProps) {
  const { state, setHabitCompletion, saving, conflict } = useApp();
  const { today } = useDay();
  const futureNote = useId();
  const visible = habits
    .filter((habit) => !scheduledOnly || isHabitScheduled(habit, date))
    .slice(0, limit ?? habits.length);
  return (
    <div>
      <div className="habit-list">
        {visible.map((habit) => {
          const scheduled = isHabitScheduled(habit, date);
          const completed = isHabitCompleted(state.data.habitChecks, habit.id, date);
          const schedule = getHabitSchedule(habit, date) ?? habit.scheduleVersions.at(-1)!.schedule;
          const frequency =
            schedule.kind === 'daily'
              ? copy.habits.daily
              : schedule.kind === 'weekdays'
                ? schedule.days.map((day) => copy.calendar.weekdays[day - 1]).join(', ')
                : copy.habits.intervalLabel(schedule.interval);
          const stats = compact
            ? null
            : getHabitStats(habit, state.data.habitChecks, 'week', date, today);
          return (
            <article
              className={`habit-record habit-color-${habit.color} ${completed ? 'habit-record--complete' : ''}`}
              key={habit.id}
              aria-label={habit.title}
            >
              <label className="habit-record__check">
                <input
                  type="checkbox"
                  aria-label={copy.habits.check(habit.title)}
                  checked={completed}
                  disabled={!scheduled || date > today || saving || conflict}
                  aria-describedby={date > today ? futureNote : undefined}
                  onChange={(event) => {
                    void setHabitCompletion(habit.id, date, event.target.checked).catch(
                      () => undefined,
                    );
                  }}
                />
              </label>
              <div className="habit-record__body">
                <h3>{habit.title}</h3>
                {!compact && habit.description && <p>{habit.description}</p>}
                {!compact && (
                  <div className="habit-record__meta">
                    <span>
                      <i className="habit-record__dot" aria-hidden="true" />
                      {frequency}
                    </span>
                    {!scheduled && (
                      <span>
                        {date < habit.startDate
                          ? copy.habits.starts(formatLocalDate(habit.startDate))
                          : copy.habits.notScheduled}
                      </span>
                    )}
                  </div>
                )}
                {stats && (
                  <dl className="habit-record__streaks">
                    <div>
                      <dt>
                        <Flame size={13} aria-hidden="true" />
                        {copy.habits.streak}
                      </dt>
                      <dd>{stats.currentStreak}</dd>
                    </div>
                    <div>
                      <dt>{copy.habits.bestStreak}</dt>
                      <dd>{stats.bestStreak}</dd>
                    </div>
                  </dl>
                )}
              </div>
              {(onEdit || onDelete) && (
                <div className="record-actions">
                  {onEdit && (
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={copy.habits.edit(habit.title)}
                      onClick={() => onEdit(habit)}
                      disabled={saving || conflict}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                  )}
                  {onDelete && (
                    <button
                      className="icon-button danger-icon"
                      type="button"
                      aria-label={copy.habits.delete(habit.title)}
                      onClick={() => onDelete(habit)}
                      disabled={saving || conflict}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {date > today && visible.length > 0 && (
        <p className="habit-future-note" id={futureNote}>
          <Info size={16} aria-hidden="true" />
          {copy.habits.future}
        </p>
      )}
    </div>
  );
}
