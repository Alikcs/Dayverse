import { useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { parseLocalDate } from '../../domain/profile';
import type { Habit, HabitDraft, HabitSchedule } from '../../domain/habits';
import { calendarHabits as copy } from '../../shared/i18n/calendarHabits';
import { Button } from '../../shared/ui/Button';
import { Field } from '../../shared/ui/Field';
import { Notice } from '../../shared/ui/Notice';

export function HabitForm({
  initial,
  date,
  onSaved,
  onCancel,
}: {
  initial?: Habit;
  date: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { saveHabit, saving, conflict } = useApp();
  const [draft, setDraft] = useState<HabitDraft>(() =>
    initial
      ? {
          title: initial.title,
          description: initial.description,
          color: initial.color,
          startDate: initial.startDate,
          schedule: initial.scheduleVersions.at(-1)!.schedule,
        }
      : {
          title: '',
          description: '',
          color: 'violet',
          startDate: date,
          schedule: { kind: 'daily' },
        },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const edit = (value: Partial<HabitDraft>) => {
    setDraft((previous) => ({ ...previous, ...value }));
    setError(null);
  };
  const setKind = (kind: HabitSchedule['kind']) =>
    edit({
      schedule:
        kind === 'daily'
          ? { kind }
          : kind === 'weekdays'
            ? { kind, days: [1, 2, 3, 4, 5] }
            : { kind, interval: 2, anchor: draft.startDate },
    });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const invalid: Record<string, string> = {};
    if (!draft.title.trim() || draft.title.trim().length > 120)
      invalid.title = copy.habits.errors.title;
    if (draft.description.length > 2000) invalid.description = copy.habits.errors.description;
    if (!parseLocalDate(draft.startDate)) invalid.startDate = copy.habits.errors.date;
    if (draft.schedule.kind === 'weekdays' && !draft.schedule.days.length)
      invalid.schedule = copy.habits.errors.weekdays;
    if (draft.schedule.kind === 'everyNDays') {
      if (
        !Number.isInteger(draft.schedule.interval) ||
        draft.schedule.interval < 1 ||
        draft.schedule.interval > 365
      )
        invalid.interval = copy.habits.errors.interval;
      if (!parseLocalDate(draft.schedule.anchor)) invalid.anchor = copy.habits.errors.date;
    }
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      requestAnimationFrame(() =>
        document.getElementById(`habit-${Object.keys(invalid)[0]}`)?.focus(),
      );
      return;
    }
    try {
      await saveHabit(
        { ...draft, title: draft.title.trim(), description: draft.description.trim() },
        initial?.id,
      );
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.common.failed);
    }
  };
  return (
    <form className="record-form" noValidate onSubmit={(event) => void submit(event)}>
      <fieldset className="plain-fieldset" disabled={saving || conflict}>
        <Field
          id="habit-title"
          label={copy.habits.titleLabel}
          hint={copy.habits.titleHint}
          error={errors.title}
        >
          <input
            id="habit-title"
            value={draft.title}
            maxLength={120}
            autoFocus
            onChange={(event) => edit({ title: event.target.value })}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'habit-title-error' : 'habit-title-hint'}
          />
        </Field>
        <div className="field-grid record-form__dates">
          <Field
            id="habit-startDate"
            label={copy.habits.startDate}
            hint={copy.habits.startHint}
            error={errors.startDate}
          >
            <input
              id="habit-startDate"
              type="date"
              value={draft.startDate}
              readOnly={Boolean(initial)}
              onChange={(event) =>
                edit({
                  startDate: event.target.value,
                  schedule:
                    draft.schedule.kind === 'everyNDays' &&
                    draft.schedule.anchor === draft.startDate
                      ? { ...draft.schedule, anchor: event.target.value }
                      : draft.schedule,
                })
              }
              aria-invalid={Boolean(errors.startDate)}
              aria-describedby={errors.startDate ? 'habit-startDate-error' : 'habit-startDate-hint'}
            />
          </Field>
          <Field id="habit-schedule" label={copy.habits.frequency} error={errors.schedule}>
            <select
              id="habit-schedule"
              value={draft.schedule.kind}
              onChange={(event) => setKind(event.target.value as HabitSchedule['kind'])}
              aria-invalid={Boolean(errors.schedule)}
              aria-describedby={errors.schedule ? 'habit-schedule-error' : undefined}
            >
              <option value="daily">{copy.habits.daily}</option>
              <option value="weekdays">{copy.habits.weekly}</option>
              <option value="everyNDays">{copy.habits.interval}</option>
            </select>
          </Field>
        </div>
        {draft.schedule.kind === 'weekdays' && (
          <fieldset className="weekday-fieldset">
            <legend>{copy.habits.weekdays}</legend>
            <div className="weekday-options">
              {copy.habits.weekdayNames.map((day, index) => {
                const weekday = (index + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
                const schedule = draft.schedule as Extract<HabitSchedule, { kind: 'weekdays' }>;
                return (
                  <label className="weekday-option" key={day}>
                    <input
                      type="checkbox"
                      aria-label={day}
                      checked={schedule.days.includes(weekday)}
                      onChange={(event) =>
                        edit({
                          schedule: {
                            ...schedule,
                            days: event.target.checked
                              ? [...schedule.days, weekday].sort((a, b) => a - b)
                              : schedule.days.filter((value) => value !== weekday),
                          },
                        })
                      }
                    />
                    <span>{copy.calendar.weekdays[index]}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        {draft.schedule.kind === 'everyNDays' && (
          <div className="field-grid record-form__dates">
            <Field id="habit-interval" label={copy.habits.every} error={errors.interval}>
              <input
                id="habit-interval"
                type="number"
                min={1}
                max={365}
                value={Number.isNaN(draft.schedule.interval) ? '' : draft.schedule.interval}
                onChange={(event) => {
                  if (draft.schedule.kind === 'everyNDays')
                    edit({
                      schedule: {
                        ...draft.schedule,
                        interval:
                          event.target.value === '' ? Number.NaN : Number(event.target.value),
                      },
                    });
                }}
                aria-invalid={Boolean(errors.interval)}
                aria-describedby={errors.interval ? 'habit-interval-error' : undefined}
              />
            </Field>
            <Field id="habit-anchor" label={copy.habits.anchor} error={errors.anchor}>
              <input
                id="habit-anchor"
                type="date"
                value={draft.schedule.anchor}
                onChange={(event) => {
                  if (draft.schedule.kind === 'everyNDays')
                    edit({ schedule: { ...draft.schedule, anchor: event.target.value } });
                }}
                aria-invalid={Boolean(errors.anchor)}
                aria-describedby={errors.anchor ? 'habit-anchor-error' : undefined}
              />
            </Field>
          </div>
        )}
        {initial && <p className="record-form__hint">{copy.habits.historyHint}</p>}
        <Field
          id="habit-description"
          label={copy.common.description}
          hint={copy.calendar.descriptionHint}
          error={errors.description}
        >
          <textarea
            id="habit-description"
            value={draft.description}
            maxLength={2000}
            onChange={(event) => edit({ description: event.target.value })}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={
              errors.description ? 'habit-description-error' : 'habit-description-hint'
            }
          />
        </Field>
        <fieldset className="habit-color-options">
          <legend>{copy.habits.color}</legend>
          <div className="accent-options">
            {(['violet', 'blue', 'teal', 'rose'] as const).map((color) => (
              <label
                key={color}
                className={`accent-option ${draft.color === color ? 'accent-option--selected' : ''}`}
              >
                <input
                  className="visually-hidden"
                  type="radio"
                  name="habit-color"
                  value={color}
                  checked={draft.color === color}
                  onChange={() => edit({ color })}
                />
                <span className={`accent-swatch accent-swatch--${color}`} aria-hidden="true">
                  {draft.color === color && <Check size={16} />}
                </span>
                <span>{copy.habits.colors[color]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </fieldset>
      {error && <Notice variant="error">{error}</Notice>}
      <div className="dialog__actions">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>
          {copy.common.cancel}
        </Button>
        <Button type="submit" disabled={saving || conflict}>
          {saving ? copy.common.saving : copy.habits.save}
        </Button>
      </div>
    </form>
  );
}
