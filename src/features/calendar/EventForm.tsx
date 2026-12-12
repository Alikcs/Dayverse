import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import type { CalendarEvent, EventDraft } from '../../domain/calendar';
import { parseLocalDate } from '../../domain/profile';
import { calendarHabits as copy } from '../../shared/i18n/calendarHabits';
import { Button } from '../../shared/ui/Button';
import { Field } from '../../shared/ui/Field';
import { Notice } from '../../shared/ui/Notice';

export function EventForm({
  initial,
  date,
  onSaved,
  onCancel,
}: {
  initial?: CalendarEvent;
  date: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const { saveEvent, saving, conflict } = useApp();
  const [draft, setDraft] = useState<EventDraft>(() =>
    initial
      ? {
          title: initial.title,
          description: initial.description,
          date: initial.date,
          time: initial.time,
        }
      : { title: '', description: '', date, time: null },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const edit = (value: Partial<EventDraft>) => {
    setDraft((previous) => ({ ...previous, ...value }));
    setError(null);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const invalid: Record<string, string> = {};
    if (!draft.title.trim() || draft.title.trim().length > 120)
      invalid.title = copy.calendar.errors.title;
    if (!parseLocalDate(draft.date)) invalid.date = copy.calendar.errors.date;
    if (draft.description.length > 2000) invalid.description = copy.calendar.errors.description;
    if (draft.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(draft.time))
      invalid.time = copy.calendar.errors.time;
    setErrors(invalid);
    if (Object.keys(invalid).length) {
      requestAnimationFrame(() =>
        document.getElementById(`event-${Object.keys(invalid)[0]}`)?.focus(),
      );
      return;
    }
    try {
      await saveEvent(
        { ...draft, title: draft.title.trim(), description: draft.description.trim() },
        initial?.id,
      );
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : copy.common.failed);
    }
  };
  return (
    <form className="record-form" onSubmit={(event) => void submit(event)} noValidate>
      <fieldset className="plain-fieldset" disabled={saving || conflict}>
        <Field
          id="event-title"
          label={copy.calendar.titleLabel}
          hint={copy.calendar.titleHint}
          error={errors.title}
        >
          <input
            id="event-title"
            value={draft.title}
            maxLength={120}
            autoFocus
            onChange={(event) => edit({ title: event.target.value })}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'event-title-error' : 'event-title-hint'}
          />
        </Field>
        <div className="field-grid record-form__dates">
          <Field id="event-date" label={copy.calendar.dateLabel} error={errors.date}>
            <input
              id="event-date"
              type="date"
              value={draft.date}
              onChange={(event) => edit({ date: event.target.value })}
              aria-invalid={Boolean(errors.date)}
              aria-describedby={errors.date ? 'event-date-error' : undefined}
            />
          </Field>
          <Field
            id="event-time"
            label={copy.calendar.timeLabel}
            hint={copy.calendar.timeHint}
            error={errors.time}
          >
            <input
              id="event-time"
              type="time"
              value={draft.time ?? ''}
              onChange={(event) => edit({ time: event.target.value || null })}
              aria-invalid={Boolean(errors.time)}
              aria-describedby={errors.time ? 'event-time-error' : 'event-time-hint'}
            />
          </Field>
        </div>
        <Field
          id="event-description"
          label={copy.common.description}
          hint={copy.calendar.descriptionHint}
          error={errors.description}
        >
          <textarea
            id="event-description"
            value={draft.description}
            maxLength={2000}
            onChange={(event) => edit({ description: event.target.value })}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={
              errors.description ? 'event-description-error' : 'event-description-hint'
            }
          />
        </Field>
      </fieldset>
      {error && <Notice variant="error">{error}</Notice>}
      <div className="dialog__actions">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>
          {copy.common.cancel}
        </Button>
        <Button type="submit" disabled={saving || conflict}>
          {saving ? copy.common.saving : copy.calendar.save}
        </Button>
      </div>
    </form>
  );
}
