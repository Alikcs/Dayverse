import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Check, CheckCircle2, Heart, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../app/AppContext';
import type { Profile } from '../domain/models';
import { getAge, getZodiac, INTERESTS } from '../domain/profile';
import { validateAvatar } from '../infrastructure/persistence/validateAvatar';
import { ru } from '../shared/i18n/ru';
import { Avatar } from '../shared/ui/Avatar';
import { Button } from '../shared/ui/Button';
import { Card } from '../shared/ui/Card';
import { Field } from '../shared/ui/Field';
import { Notice } from '../shared/ui/Notice';
import { useToday } from '../shared/ui/useToday';

export default function ProfilePage() {
  const { state, avatarUrl, updateProfile, saving, conflict } = useApp();
  const [form, setForm] = useState<Profile>(() => ({ ...state.data.profile }));
  const [dirty, setDirty] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null | undefined>(undefined);
  const [filePreview, setFilePreview] = useState<{ file: File; url: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const avatarValidation = useRef(0);
  const [validatingAvatar, setValidatingAvatar] = useState(false);
  const { today } = useToday(state.data.settings.timeZone);
  const age = form.birthDate ? getAge(form.birthDate, today) : null;
  const zodiac = form.birthDate ? getZodiac(form.birthDate) : null;
  const previewUrl =
    avatarFile === null
      ? null
      : avatarFile instanceof File
        ? filePreview?.file === avatarFile
          ? filePreview.url
          : null
        : state.data.profile.avatarAssetId
          ? avatarUrl
          : null;

  useEffect(() => {
    if (!dirty) setForm({ ...state.data.profile });
  }, [state.data.profile, dirty]);
  useEffect(() => {
    if (avatarFile instanceof File) {
      const url = URL.createObjectURL(avatarFile);
      setFilePreview({ file: avatarFile, url });
      return () => URL.revokeObjectURL(url);
    }
    setFilePreview(null);
  }, [avatarFile]);

  const edit = (value: Partial<Profile>) => {
    setForm((previous) => ({ ...previous, ...value }));
    setDirty(true);
    setResult(null);
  };
  const chooseAvatar = async (file?: File) => {
    if (!file) return;
    const operation = ++avatarValidation.current;
    setValidatingAvatar(true);
    try {
      await validateAvatar(file);
      if (operation !== avatarValidation.current) return;
      setErrors((previous) => ({ ...previous, avatar: '' }));
      setAvatarFile(file);
      setDirty(true);
      setResult(null);
    } catch (error) {
      if (operation === avatarValidation.current)
        setErrors((previous) => ({
          ...previous,
          avatar: error instanceof Error ? error.message : ru.profile.errors.avatarDecode,
        }));
    } finally {
      if (operation === avatarValidation.current) setValidatingAvatar(false);
    }
  };
  const cancelAvatar = () => {
    avatarValidation.current++;
    setValidatingAvatar(false);
    setAvatarFile(undefined);
    edit({ avatarAssetId: state.data.profile.avatarAssetId });
    setErrors((previous) => ({ ...previous, avatar: '' }));
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (validatingAvatar) return;
    const nextErrors: Record<string, string> = {};
    if (form.displayName.trim().length > 60) nextErrors.name = ru.profile.errors.name;
    if (form.birthDate && (form.birthDate > today || getAge(form.birthDate, today) === null))
      nextErrors.birthDate = ru.profile.errors.birthDate;
    if (errors.avatar) nextErrors.avatar = errors.avatar;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() =>
        document
          .getElementById(
            nextErrors.name
              ? 'profile-name'
              : nextErrors.birthDate
                ? 'profile-birthdate'
                : 'avatar-trigger',
          )
          ?.focus(),
      );
      return;
    }
    try {
      await updateProfile(
        {
          ...form,
          displayName: form.displayName.trim(),
          avatarAssetId: avatarFile === null ? null : form.avatarAssetId,
        },
        avatarFile,
      );
      setDirty(false);
      setAvatarFile(undefined);
      setResult({ success: true, message: ru.profile.saved });
    } catch (error) {
      setResult({
        success: false,
        message: error instanceof Error ? error.message : ru.common.saveFailed,
      });
    }
  };

  return (
    <div className="page profile-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{ru.profile.eyebrow}</p>
          <h1>{ru.profile.title}</h1>
          <p className="page-heading__description">{ru.profile.subtitle}</p>
        </div>
        <span className="page-heading__ornament" aria-hidden="true">
          <Heart size={25} strokeWidth={1.4} />
        </span>
      </div>
      <div className="form-layout">
        <form className="form-stack" onSubmit={(event) => void submit(event)} noValidate>
          <Card title={ru.profile.personalTitle} description={ru.profile.personalDescription}>
            <fieldset className="plain-fieldset" disabled={saving || conflict}>
              <div className="avatar-editor">
                <Avatar src={previewUrl} name={form.displayName} size="large" />
                <div className="avatar-editor__actions">
                  <strong>{ru.profile.avatarTitle}</strong>
                  <p>{ru.profile.avatarHint}</p>
                  <div className="inline-actions">
                    <Button
                      id="avatar-trigger"
                      variant="secondary"
                      size="small"
                      onClick={() => fileInput.current?.click()}
                    >
                      <Camera size={16} aria-hidden="true" />
                      {ru.profile.upload}
                    </Button>
                    {(previewUrl || form.avatarAssetId) && (
                      <Button
                        variant="ghost"
                        size="small"
                        onClick={() => {
                          setAvatarFile(null);
                          edit({ avatarAssetId: null });
                          setErrors((previous) => ({ ...previous, avatar: '' }));
                        }}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        {ru.profile.removeAvatar}
                      </Button>
                    )}
                    {(errors.avatar || avatarFile !== undefined) && (
                      <Button variant="ghost" size="small" onClick={cancelAvatar}>
                        {ru.profile.cancelAvatar}
                      </Button>
                    )}
                  </div>
                  {validatingAvatar && <p role="status">{ru.profile.validatingAvatar}</p>}
                  <input
                    id="avatar-upload"
                    ref={fileInput}
                    className="visually-hidden"
                    tabIndex={-1}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label={ru.profile.upload}
                    aria-invalid={Boolean(errors.avatar)}
                    aria-describedby={errors.avatar ? 'avatar-error' : undefined}
                    onChange={(event) => {
                      void chooseAvatar(event.currentTarget.files?.[0]);
                      event.currentTarget.value = '';
                    }}
                  />
                  {errors.avatar && (
                    <p className="field__error" id="avatar-error" role="alert">
                      {errors.avatar}
                    </p>
                  )}
                </div>
              </div>
              <div className="field-grid">
                <Field
                  id="profile-name"
                  label={ru.profile.name}
                  hint={ru.profile.nameHint}
                  error={errors.name}
                >
                  <input
                    id="profile-name"
                    name="displayName"
                    autoComplete="given-name"
                    placeholder={ru.profile.namePlaceholder}
                    maxLength={60}
                    value={form.displayName}
                    onChange={(event) => edit({ displayName: event.target.value })}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'profile-name-error' : 'profile-name-hint'}
                  />
                </Field>
                <Field
                  id="profile-birthdate"
                  label={ru.profile.birthday}
                  hint={ru.profile.birthdayHint}
                  error={errors.birthDate}
                >
                  <input
                    id="profile-birthdate"
                    name="birthDate"
                    type="date"
                    autoComplete="bday"
                    max={today}
                    value={form.birthDate ?? ''}
                    onChange={(event) => edit({ birthDate: event.target.value || null })}
                    aria-invalid={Boolean(errors.birthDate)}
                    aria-describedby={
                      errors.birthDate ? 'profile-birthdate-error' : 'profile-birthdate-hint'
                    }
                  />
                </Field>
              </div>
              {age !== null && zodiac ? (
                <div className="derived-details">
                  <div>
                    <span className="derived-details__symbol" aria-hidden="true">
                      {zodiac.symbol}
                    </span>
                    <div>
                      <span className="muted">{ru.profile.zodiac}</span>
                      <strong>{zodiac.label}</strong>
                    </div>
                  </div>
                  <div>
                    <span className="derived-details__symbol" aria-hidden="true">
                      <Sparkles size={21} />
                    </span>
                    <div>
                      <span className="muted">{ru.profile.age}</span>
                      <strong>{ru.common.years(age)}</strong>
                    </div>
                  </div>
                  <p>{ru.profile.entertainment}</p>
                </div>
              ) : (
                <p className="birthday-empty">
                  <Sparkles size={17} aria-hidden="true" />
                  {ru.profile.birthdayEmpty}
                </p>
              )}
            </fieldset>
          </Card>
          <Card title={ru.profile.interestsTitle} description={ru.profile.interestsDescription}>
            <fieldset className="plain-fieldset" disabled={saving || conflict}>
              <legend className="visually-hidden">{ru.profile.interestsLabel}</legend>
              <div className="interest-options">
                {INTERESTS.map((interest) => {
                  const selected = form.interestCategoryIds.includes(interest.id);
                  return (
                    <button
                      key={interest.id}
                      className={`interest-option ${selected ? 'interest-option--selected' : ''}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        edit({
                          interestCategoryIds: selected
                            ? form.interestCategoryIds.filter((id) => id !== interest.id)
                            : [...form.interestCategoryIds, interest.id],
                        })
                      }
                    >
                      {selected && <Check size={15} aria-hidden="true" />}
                      {interest.label}
                    </button>
                  );
                })}
              </div>
              <p className="selection-count" aria-live="polite">
                {ru.profile.selected(form.interestCategoryIds.length)}
              </p>
            </fieldset>
          </Card>
          {result && (
            <Notice variant={result.success ? 'success' : 'error'}>{result.message}</Notice>
          )}
          <div className="form-footer">
            <p>{dirty ? ru.common.unsaved : ru.common.savedHint}</p>
            <Button type="submit" disabled={saving || conflict || validatingAvatar}>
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
          <Card className="profile-preview">
            <span className="card__kicker">{ru.profile.preview}</span>
            <div className="profile-preview__art" aria-hidden="true">
              <span />
              <span />
            </div>
            <Avatar src={previewUrl} name={form.displayName} size="large" />
            <h2>{form.displayName || ru.profile.anonymous}</h2>
            {zodiac && (
              <p className="profile-preview__sign">
                {zodiac.symbol} {zodiac.label}
              </p>
            )}
            <div className="profile-preview__tags">
              {INTERESTS.filter((interest) => form.interestCategoryIds.includes(interest.id))
                .slice(0, 3)
                .map((interest) => (
                  <span key={interest.id}>{interest.label}</span>
                ))}
            </div>
          </Card>
          <div className="aside-note">
            <ShieldCheck size={22} strokeWidth={1.5} aria-hidden="true" />
            <h2>{ru.profile.privacyTitle}</h2>
            <p>{ru.profile.privacyBody}</p>
            <span className="aside-note__mark" aria-hidden="true">
              <CheckCircle2 size={16} />
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
