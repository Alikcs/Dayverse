import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Download,
  Laptop,
  LockKeyhole,
  Moon,
  Palette,
  RotateCcw,
  Settings2,
  Sun,
  Trash2,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import type { Settings } from '../domain/models';
import { ru } from '../shared/i18n/ru';
import { Button } from '../shared/ui/Button';
import { Card } from '../shared/ui/Card';
import { Dialog } from '../shared/ui/Dialog';
import { Field } from '../shared/ui/Field';
import { Notice } from '../shared/ui/Notice';

const themes = [
  { id: 'light', Icon: Sun },
  { id: 'dark', Icon: Moon },
  { id: 'system', Icon: Laptop },
] as const;
const accents = ['violet', 'blue', 'teal', 'rose'] as const;

export default function SettingsPage() {
  const { state, updateSettings, saving, conflict, reset, exportSnapshot } = useApp();
  const [form, setForm] = useState<Settings>(() => ({ ...state.data.settings }));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmed, setResetConfirmed] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) setForm({ ...state.data.settings });
  }, [state.data.settings, dirty]);
  const edit = (value: Partial<Settings>) => {
    setForm((previous) => ({ ...previous, ...value }));
    setDirty(true);
    setResult(null);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.productDisplayName.trim() || form.productDisplayName.trim().length > 40)
      nextErrors.name = ru.settings.errors.name;
    try {
      new Intl.DateTimeFormat('ru-RU', { timeZone: form.timeZone });
    } catch {
      nextErrors.timezone = ru.settings.errors.timezone;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() =>
        document.getElementById(nextErrors.name ? 'space-name' : 'space-timezone')?.focus(),
      );
      return;
    }
    try {
      await updateSettings({ ...form, productDisplayName: form.productDisplayName.trim() });
      setDirty(false);
      setResult({ success: true, message: ru.settings.saved });
    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error ? error.message : ru.common.saveFailed,
      });
    }
  };
  const restore = async () => {
    try {
      await updateSettings({ ...state.data.settings, theme: 'system', accent: 'violet' });
      setForm((previous) => ({ ...previous, theme: 'system', accent: 'violet' }));
      setResult({ success: true, message: ru.settings.restored });
    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error ? error.message : ru.common.saveFailed,
      });
    }
  };
  const clear = async () => {
    if (!resetConfirmed) return;
    try {
      await reset();
      setResetOpen(false);
      setResetConfirmed(false);
      setDirty(false);
      setResult({ success: true, message: ru.settings.resetSuccess });
    } catch (error) {
      setResetError(error instanceof Error ? error.message : ru.common.saveFailed);
    }
  };
  const timezones = Object.entries(ru.settings.timezones);
  if (!timezones.some(([id]) => id === form.timeZone))
    timezones.push([form.timeZone, form.timeZone as (typeof timezones)[number][1]]);

  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{ru.settings.eyebrow}</p>
          <h1>{ru.settings.title}</h1>
          <p className="page-heading__description">{ru.settings.subtitle}</p>
        </div>
        <span className="page-heading__ornament" aria-hidden="true">
          <Settings2 size={25} strokeWidth={1.4} />
        </span>
      </div>
      <div className="form-layout">
        <form className="form-stack" noValidate onSubmit={(event) => void submit(event)}>
          <Card title={ru.settings.generalTitle} description={ru.settings.generalHint}>
            <fieldset className="plain-fieldset" disabled={saving || conflict}>
              <div className="field-grid">
                <Field
                  id="space-name"
                  label={ru.settings.name}
                  hint={ru.settings.nameHint}
                  error={errors.name}
                >
                  <input
                    id="space-name"
                    name="productDisplayName"
                    maxLength={40}
                    value={form.productDisplayName}
                    onChange={(event) => edit({ productDisplayName: event.target.value })}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'space-name-error' : 'space-name-hint'}
                  />
                </Field>
                <Field
                  id="space-timezone"
                  label={ru.settings.timezone}
                  hint={ru.settings.timezoneHint}
                  error={errors.timezone}
                >
                  <select
                    id="space-timezone"
                    value={form.timeZone}
                    onChange={(event) => edit({ timeZone: event.target.value })}
                    aria-invalid={Boolean(errors.timezone)}
                    aria-describedby={
                      errors.timezone ? 'space-timezone-error' : 'space-timezone-hint'
                    }
                  >
                    {timezones.map(([id, label]) => (
                      <option value={id} key={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </fieldset>
          </Card>
          <Card title={ru.settings.appearanceTitle} description={ru.settings.appearanceHint}>
            <fieldset className="plain-fieldset appearance-fieldset" disabled={saving || conflict}>
              <legend>{ru.settings.themeLegend}</legend>
              <div className="theme-options">
                {themes.map(({ id, Icon }) => (
                  <label
                    key={id}
                    className={`theme-option ${form.theme === id ? 'theme-option--selected' : ''}`}
                  >
                    <input
                      className="visually-hidden"
                      type="radio"
                      name="theme"
                      value={id}
                      checked={form.theme === id}
                      onChange={() => edit({ theme: id })}
                    />
                    <span className={`theme-preview theme-preview--${id}`} aria-hidden="true">
                      <span className="theme-preview__sidebar" />
                      <span className="theme-preview__line" />
                      <span className="theme-preview__card" />
                      <span className="theme-preview__card theme-preview__card--small" />
                    </span>
                    <span className="theme-option__name">
                      <Icon size={16} aria-hidden="true" />
                      {ru.settings.themes[id]}
                      {form.theme === id && <Check size={15} aria-hidden="true" />}
                    </span>
                    <small>{ru.settings.themeDescriptions[id]}</small>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="plain-fieldset accent-fieldset" disabled={saving || conflict}>
              <legend>{ru.settings.accentLegend}</legend>
              <div className="accent-options">
                {accents.map((accent) => (
                  <label
                    className={`accent-option ${form.accent === accent ? 'accent-option--selected' : ''}`}
                    key={accent}
                  >
                    <input
                      className="visually-hidden"
                      type="radio"
                      name="accent"
                      value={accent}
                      checked={form.accent === accent}
                      onChange={() => edit({ accent })}
                    />
                    <span className={`accent-swatch accent-swatch--${accent}`} aria-hidden="true">
                      {form.accent === accent && <Check size={17} />}
                    </span>
                    <span>{ru.settings.accents[accent]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="restore-appearance">
              <Button
                variant="ghost"
                size="small"
                onClick={() => {
                  void restore();
                }}
                disabled={saving || conflict}
              >
                <RotateCcw size={16} aria-hidden="true" />
                {ru.settings.restore}
              </Button>
              <p>{ru.settings.restoreHint}</p>
            </div>
          </Card>
          {result && (
            <Notice variant={result.success ? 'success' : 'error'}>{result.message}</Notice>
          )}
          <div className="form-footer">
            <p>{dirty ? ru.common.unsaved : ru.common.savedHint}</p>
            <Button type="submit" disabled={saving || conflict}>
              {saving ? (
                ru.common.saving
              ) : (
                <>
                  <Check size={18} aria-hidden="true" />
                  {ru.common.save}
                </>
              )}
            </Button>
          </div>
        </form>
        <aside className="form-aside">
          <div className="settings-aside-art" aria-hidden="true">
            <Palette size={36} strokeWidth={1.2} />
            <span />
            <span />
            <span />
          </div>
          <div className="aside-note">
            <LockKeyhole size={22} strokeWidth={1.5} aria-hidden="true" />
            <h2>{ru.settings.dataTitle}</h2>
            <p>{ru.settings.dataHint}</p>
          </div>
        </aside>
      </div>
      <Card title={ru.settings.dataTitle} description={ru.settings.dataHint} className="data-card">
        <p className="data-card__intro">{ru.settings.dataBody}</p>
        <div className="data-action">
          <span className="data-action__icon">
            <Download size={21} aria-hidden="true" />
          </span>
          <div>
            <h3>{ru.settings.export}</h3>
            <p>{ru.settings.exportHint}</p>
          </div>
          <Button variant="secondary" size="small" onClick={exportSnapshot}>
            <Download size={16} aria-hidden="true" />
            {ru.settings.export}
          </Button>
        </div>
        <p className="data-stage-note">{ru.settings.exportNotice}</p>
        <div className="data-action data-action--danger">
          <span className="data-action__icon">
            <Trash2 size={20} aria-hidden="true" />
          </span>
          <div>
            <h3>{ru.settings.reset}</h3>
            <p>{ru.settings.resetHint}</p>
          </div>
          <Button
            variant="danger"
            size="small"
            disabled={saving || conflict}
            onClick={() => {
              setResetConfirmed(false);
              setResetError(null);
              setResetOpen(true);
            }}
          >
            {ru.settings.reset}
          </Button>
        </div>
      </Card>
      <Dialog
        open={resetOpen}
        onClose={() => {
          if (!saving) setResetOpen(false);
        }}
        title={ru.settings.resetTitle}
      >
        <p className="dialog__description">{ru.settings.resetBody}</p>
        <Button variant="secondary" size="small" onClick={exportSnapshot}>
          <Download size={16} aria-hidden="true" />
          {ru.settings.export}
        </Button>
        <label className="confirmation-check">
          <input
            type="checkbox"
            checked={resetConfirmed}
            disabled={saving}
            onChange={(event) => setResetConfirmed(event.target.checked)}
          />
          <span>{ru.settings.resetConfirmLabel}</span>
        </label>
        {resetError && <Notice variant="error">{resetError}</Notice>}
        <div className="dialog__actions">
          <Button variant="secondary" disabled={saving} onClick={() => setResetOpen(false)}>
            {ru.common.cancel}
          </Button>
          <Button
            variant="danger"
            disabled={!resetConfirmed || saving || conflict}
            onClick={() => {
              void clear();
            }}
          >
            {saving ? ru.common.saving : ru.settings.resetConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
