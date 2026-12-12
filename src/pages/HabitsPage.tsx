import { useState } from 'react';
import { CircleCheck, Plus } from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useDay } from '../app/DayContext';
import { shiftDate } from '../domain/calendar';
import { isHabitCompleted, isHabitScheduled, type Habit } from '../domain/habits';
import { formatLocalDate } from '../features/calendar/dateFormat';
import { HabitForm } from '../features/habits/HabitForm';
import { HabitList } from '../features/habits/HabitList';
import { HabitStatistics } from '../features/habits/HabitStatistics';
import { calendarHabits as copy } from '../shared/i18n/calendarHabits';
import { Button } from '../shared/ui/Button';
import { Card } from '../shared/ui/Card';
import { DaySelector } from '../shared/ui/DaySelector';
import { Dialog } from '../shared/ui/Dialog';
import { Notice } from '../shared/ui/Notice';

export default function HabitsPage() {
  const { state, saving, conflict, deleteHabit } = useApp();
  const { selectedDate, today, selectDate } = useDay();
  const [editor, setEditor] = useState<{ habit?: Habit } | null>(null);
  const [toDelete, setToDelete] = useState<Habit | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const scheduled = state.data.habits.filter((habit) => isHabitScheduled(habit, selectedDate));
  const other = state.data.habits.filter((habit) => !isHabitScheduled(habit, selectedDate));
  const history = Array.from({ length: 7 }, (_, index) => shiftDate(today, index - 6));
  const remove = async () => {
    if (!toDelete) return;
    try {
      await deleteHabit(toDelete.id);
      setToDelete(null);
      setNotice(copy.common.saved);
    } catch (failure) {
      setDeleteError(failure instanceof Error ? failure.message : copy.common.failed);
    }
  };
  const controls = {
    onEdit: (habit: Habit) => setEditor({ habit }),
    onDelete: (habit: Habit) => {
      setDeleteError(null);
      setToDelete(habit);
    },
  };
  return (
    <div className="page habits-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{copy.habits.eyebrow}</p>
          <h1>{copy.habits.title}</h1>
          <p className="page-heading__description">{copy.habits.subtitle}</p>
        </div>
        <Button onClick={() => setEditor({})} disabled={saving || conflict}>
          <Plus size={18} aria-hidden="true" />
          {copy.habits.add}
        </Button>
      </div>
      <DaySelector />
      <div className="habits-stack">
        {notice && (
          <Notice variant="success" onDismiss={() => setNotice(null)}>
            {notice}
          </Notice>
        )}
        <Card title={copy.habits.dayTitle} description={formatLocalDate(selectedDate)}>
          {scheduled.length ? (
            <HabitList habits={scheduled} date={selectedDate} {...controls} />
          ) : (
            <div className="empty-panel">
              <CircleCheck size={32} strokeWidth={1.3} aria-hidden="true" />
              <h3>{state.data.habits.length ? copy.habits.empty : copy.habits.noHabits}</h3>
              <p>{state.data.habits.length ? copy.habits.emptyHint : copy.habits.noHabitsHint}</p>
            </div>
          )}
        </Card>
        {other.length > 0 && (
          <Card title={copy.habits.other} description={copy.habits.otherHint}>
            <HabitList habits={other} date={selectedDate} scheduledOnly={false} {...controls} />
          </Card>
        )}
        <Card title={copy.habits.history} description={copy.habits.historyHintShort}>
          <div className="history-strip" role="group" aria-label={copy.habits.history}>
            {history.map((date) => {
              const planned = state.data.habits.filter((habit) => isHabitScheduled(habit, date));
              const count = planned.filter((habit) =>
                isHabitCompleted(state.data.habitChecks, habit.id, date),
              ).length;
              return (
                <button
                  className="history-day"
                  key={date}
                  type="button"
                  aria-label={formatLocalDate(date)}
                  aria-current={date === today ? 'date' : undefined}
                  aria-pressed={date === selectedDate}
                  onClick={() => selectDate(date)}
                >
                  <small>{formatLocalDate(date, { weekday: 'short' })}</small>
                  <strong>{Number(date.slice(8))}</strong>
                  <span className="history-day__count">
                    {count}/{planned.length}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>
        <HabitStatistics />
      </div>
      <Dialog
        open={editor !== null}
        onClose={() => {
          if (!saving) setEditor(null);
        }}
        title={editor?.habit ? copy.habits.editTitle : copy.habits.createTitle}
      >
        {editor && (
          <HabitForm
            initial={editor.habit}
            date={selectedDate}
            onCancel={() => setEditor(null)}
            onSaved={() => {
              setEditor(null);
              setNotice(copy.common.saved);
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={toDelete !== null}
        onClose={() => {
          if (!saving) setToDelete(null);
        }}
        title={copy.habits.deleteTitle}
      >
        {toDelete && (
          <>
            <p className="dialog__description">{copy.habits.deleteBody(toDelete.title)}</p>
            {deleteError && <Notice variant="error">{deleteError}</Notice>}
            <div className="dialog__actions">
              <Button variant="secondary" disabled={saving} onClick={() => setToDelete(null)}>
                {copy.common.cancel}
              </Button>
              <Button
                variant="danger"
                disabled={saving || conflict}
                onClick={() => {
                  void remove();
                }}
              >
                {saving ? copy.common.saving : copy.common.remove}
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
