import { useEffect, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { useDay } from '../app/DayContext';
import { getMonthGrid, shiftDate, type CalendarEvent } from '../domain/calendar';
import { isHabitScheduled } from '../domain/habits';
import { parseLocalDate } from '../domain/profile';
import { EventForm } from '../features/calendar/EventForm';
import { formatLocalDate } from '../features/calendar/dateFormat';
import { HabitList } from '../features/habits/HabitList';
import { calendarHabits as copy } from '../shared/i18n/calendarHabits';
import { Button } from '../shared/ui/Button';
import { Card } from '../shared/ui/Card';
import { DaySelector } from '../shared/ui/DaySelector';
import { Dialog } from '../shared/ui/Dialog';
import { Notice } from '../shared/ui/Notice';

export default function CalendarPage() {
  const { state, saving, conflict, deleteEvent } = useApp();
  const { selectedDate, today, selectDate } = useDay();
  const [visible, setVisible] = useState(() => ({
    year: Number(selectedDate.slice(0, 4)),
    month: Number(selectedDate.slice(5, 7)),
  }));
  const [yearInput, setYearInput] = useState(String(visible.year));
  const [yearError, setYearError] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ event?: CalendarEvent } | null>(null);
  const [toDelete, setToDelete] = useState<CalendarEvent | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    const year = Number(selectedDate.slice(0, 4));
    setVisible({ year, month: Number(selectedDate.slice(5, 7)) });
    setYearInput(String(year));
    setYearError(null);
  }, [selectedDate]);
  const dates = getMonthGrid(visible.year, visible.month);
  const events = state.data.events
    .filter((event) => event.date === selectedDate)
    .sort(
      (a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title, 'ru'),
    );
  const scheduled = state.data.habits.filter((habit) => isHabitScheduled(habit, selectedDate));
  const eventDates = new Set(state.data.events.map((event) => event.date));
  const focusDate = dates.includes(selectedDate)
    ? selectedDate
    : dates.includes(today)
      ? today
      : dates.find((date) => Number(date.slice(5, 7)) === visible.month)!;
  const pickDate = (date: string) => {
    if (!parseLocalDate(date)) return;
    const year = Number(date.slice(0, 4));
    setVisible({ year, month: Number(date.slice(5, 7)) });
    setYearInput(String(year));
    selectDate(date);
  };
  const moveMonth = (amount: number) => {
    const total = visible.year * 12 + visible.month - 1 + amount;
    const year = Math.floor(total / 12);
    if (year < 1 || year > 9999) return;
    setVisible({ year, month: (total % 12) + 1 });
    setYearInput(String(year));
    setYearError(null);
  };
  const applyYear = () => {
    const year = Number(yearInput);
    if (!Number.isInteger(year) || year < 1 || year > 9999) {
      setYearError(copy.calendar.errors.year);
      return;
    }
    setVisible((previous) => ({ ...previous, year }));
    setYearError(null);
  };
  const dayKeys = (event: KeyboardEvent<HTMLButtonElement>, date: string) => {
    const shifts: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (!(event.key in shifts)) return;
    event.preventDefault();
    try {
      const next = shiftDate(date, shifts[event.key]);
      if (!parseLocalDate(next)) return;
      pickDate(next);
      requestAnimationFrame(() =>
        document.querySelector<HTMLButtonElement>(`[data-calendar-date="${next}"]`)?.focus(),
      );
    } catch {
      /* The first and last supported dates cannot move beyond the calendar. */
    }
  };
  const remove = async () => {
    if (!toDelete) return;
    try {
      await deleteEvent(toDelete.id);
      setToDelete(null);
      setNotice(copy.common.saved);
    } catch (failure) {
      setDeleteError(failure instanceof Error ? failure.message : copy.common.failed);
    }
  };
  return (
    <div className="page calendar-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{copy.calendar.eyebrow}</p>
          <h1>{copy.calendar.title}</h1>
          <p className="page-heading__description">{copy.calendar.subtitle}</p>
        </div>
        <Button onClick={() => setEditor({})} disabled={saving || conflict}>
          <Plus size={18} aria-hidden="true" />
          {copy.calendar.add}
        </Button>
      </div>
      <DaySelector onToday={() => pickDate(today)} />
      {notice && (
        <Notice variant="success" onDismiss={() => setNotice(null)} className="calendar-notice">
          {notice}
        </Notice>
      )}
      <div className="calendar-layout">
        <Card className="calendar-panel">
          <div className="calendar-toolbar">
            <div className="calendar-toolbar__inputs">
              <label className="visually-hidden" htmlFor="calendar-month">
                {copy.calendar.month}
              </label>
              <select
                id="calendar-month"
                value={visible.month}
                onChange={(event) =>
                  setVisible((previous) => ({ ...previous, month: Number(event.target.value) }))
                }
              >
                {copy.calendar.monthNames.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
              <label className="visually-hidden" htmlFor="calendar-year">
                {copy.calendar.year}
              </label>
              <input
                id="calendar-year"
                type="number"
                min={1}
                max={9999}
                inputMode="numeric"
                value={yearInput}
                onChange={(event) => setYearInput(event.target.value)}
                onBlur={applyYear}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applyYear();
                  }
                }}
                aria-invalid={Boolean(yearError)}
                aria-describedby={yearError ? 'calendar-year-error' : undefined}
              />
            </div>
            <div className="calendar-toolbar__arrows">
              <button
                className="icon-button"
                type="button"
                aria-label={copy.calendar.previous}
                disabled={visible.year === 1 && visible.month === 1}
                onClick={() => moveMonth(-1)}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                className="icon-button"
                type="button"
                aria-label={copy.calendar.next}
                disabled={visible.year === 9999 && visible.month === 12}
                onClick={() => moveMonth(1)}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
          {yearError && (
            <p className="field__error" id="calendar-year-error" role="alert">
              {yearError}
            </p>
          )}
          <div className="calendar-weekdays" aria-hidden="true">
            {copy.calendar.weekdays.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="calendar-grid" role="group" aria-label={copy.calendar.grid}>
            {dates.map((day) => {
              const valid = parseLocalDate(day);
              const habitDay =
                valid && state.data.habits.some((habit) => isHabitScheduled(habit, day));
              return (
                <button
                  key={day}
                  type="button"
                  className={`calendar-day ${Number(day.slice(5, 7)) !== visible.month ? 'calendar-day--outside' : ''}`}
                  aria-label={valid ? formatLocalDate(day) : day}
                  aria-current={day === today ? 'date' : undefined}
                  aria-pressed={day === selectedDate}
                  data-calendar-date={day}
                  disabled={!valid}
                  tabIndex={day === focusDate ? 0 : -1}
                  onClick={() => pickDate(day)}
                  onKeyDown={(event) => dayKeys(event, day)}
                >
                  <span>{Number(day.split('-').at(-1))}</span>
                  <span className="calendar-day__markers" aria-hidden="true">
                    {eventDates.has(day) && <span />}
                    {habitDay && <span className="habit-marker" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="calendar-legend">
            <span>
              <i className="calendar-legend__event" aria-hidden="true" />
              {copy.calendar.eventLegend}
            </span>
            <span>
              <i className="calendar-legend__habit" aria-hidden="true" />
              {copy.calendar.habitLegend}
            </span>
            <span>
              {copy.calendar.today} · {formatLocalDate(today, { day: 'numeric', month: 'short' })}
            </span>
          </div>
        </Card>
        <div className="agenda-stack">
          <Card title={copy.calendar.agenda} className="agenda-card">
            <p className="agenda-card__date">{formatLocalDate(selectedDate)}</p>
            {events.length ? (
              <div className="event-list">
                {events.map((event) => (
                  <article className="event-record" key={event.id} aria-label={event.title}>
                    <span className="event-record__time">{event.time || copy.calendar.allDay}</span>
                    <div className="event-record__body">
                      <h3>{event.title}</h3>
                      {event.description && <p>{event.description}</p>}
                    </div>
                    <div className="record-actions">
                      <button
                        className="icon-button"
                        type="button"
                        aria-label={copy.calendar.edit(event.title)}
                        disabled={saving || conflict}
                        onClick={() => setEditor({ event })}
                      >
                        <Pencil size={15} aria-hidden="true" />
                      </button>
                      <button
                        className="icon-button danger-icon"
                        type="button"
                        aria-label={copy.calendar.delete(event.title)}
                        disabled={saving || conflict}
                        onClick={() => {
                          setDeleteError(null);
                          setToDelete(event);
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-panel">
                <CalendarDays size={28} strokeWidth={1.4} aria-hidden="true" />
                <h3>{copy.calendar.empty}</h3>
                <p>{copy.calendar.emptyHint}</p>
              </div>
            )}
          </Card>
          <Card title={copy.habits.dayTitle} className="agenda-card">
            {scheduled.length ? (
              <HabitList habits={scheduled} date={selectedDate} compact />
            ) : (
              <div className="empty-panel">
                <CircleCheck size={28} strokeWidth={1.4} aria-hidden="true" />
                <h3>{copy.habits.empty}</h3>
                <p>{copy.habits.emptyHint}</p>
              </div>
            )}
            <Link className="text-link agenda-link" to="/habits">
              {copy.habits.all}
            </Link>
          </Card>
        </div>
      </div>
      <Dialog
        open={editor !== null}
        onClose={() => {
          if (!saving) setEditor(null);
        }}
        title={editor?.event ? copy.calendar.editTitle : copy.calendar.createTitle}
      >
        {editor && (
          <EventForm
            initial={editor.event}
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
        title={copy.calendar.deleteTitle}
      >
        {toDelete && (
          <>
            <p className="dialog__description">{copy.calendar.deleteBody(toDelete.title)}</p>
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
