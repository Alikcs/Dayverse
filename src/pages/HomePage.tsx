import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  CheckCheck,
  Circle,
  LockKeyhole,
  Palette,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useApp } from '../app/AppContext';
import { INTERESTS } from '../domain/profile';
import { ru } from '../shared/i18n/ru';
import { Card } from '../shared/ui/Card';
import { Avatar } from '../shared/ui/Avatar';
import { useDay } from '../app/DayContext';
import { DaySelector } from '../shared/ui/DaySelector';
import { OverviewAgenda } from '../features/calendar/OverviewAgenda';
import { DailyWidgets } from '../features/daily/DailyWidgets';
import { HeroAffirmation } from '../features/daily/HeroAffirmation';
import { NewsPreview } from '../features/news/NewsPreview';

export default function HomePage() {
  const { state, avatarUrl, dismissWelcome, updateSettings, saving, conflict } = useApp();
  const { profile, settings, onboardingDismissed } = state.data;
  const { selectedDate, today } = useDay();
  const now = new Date(`${selectedDate}T12:00:00Z`);
  const reduced = useReducedMotion();
  const date = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    timeZone: 'UTC',
  }).format(now);
  const month =
    new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })
      .formatToParts(now)
      .find((part) => part.type === 'month')?.value ?? '';
  const weekday = new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(now);
  const year = new Intl.DateTimeFormat('ru-RU', {
    year: 'numeric',
    timeZone: 'UTC',
  }).format(now);
  const details = [
    { label: ru.home.name, filled: Boolean(profile.displayName.trim()) },
    { label: ru.home.avatar, filled: Boolean(profile.avatarAssetId) },
    { label: ru.home.birthday, filled: Boolean(profile.birthDate) },
    { label: ru.home.interests, filled: profile.interestCategoryIds.length > 0 },
  ];
  const completed = details.filter((detail) => detail.filled).length;
  const hasProfileDetails = completed > 0;
  const showIntroduction = !hasProfileDetails && !onboardingDismissed;
  const interests = INTERESTS.filter((item) => profile.interestCategoryIds.includes(item.id));

  return (
    <div className="page home-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{ru.home.eyebrow}</p>
          <h1>{ru.home.title}</h1>
          <p className="page-heading__description">{ru.home.subtitle}</p>
        </div>
        <span className="page-heading__ornament" aria-hidden="true">
          <Sparkles size={24} strokeWidth={1.3} />
        </span>
      </div>
      {!onboardingDismissed && (
        <section className="welcome-note" aria-label={ru.home.welcomeTitle}>
          <span className="welcome-note__icon">
            <LockKeyhole size={20} aria-hidden="true" />
          </span>
          <div>
            <h2>{ru.home.welcomeTitle}</h2>
            <p>{ru.home.welcomeBody}</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label={ru.home.welcomeDismiss}
            disabled={saving || conflict}
            onClick={() => {
              void dismissWelcome().catch(() => undefined);
            }}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </section>
      )}
      <DaySelector compact />
      <div className="bento-grid">
        <section
          className={`day-card ${showIntroduction ? 'day-card--welcome' : ''}`}
          aria-label={selectedDate === today ? ru.home.today : 'Выбранный день'}
        >
          <div className="day-card__content">
            <p className="day-card__eyebrow">
              <span aria-hidden="true" />
              {selectedDate === today ? ru.home.today : 'Выбранный день'} · {year}
            </p>
            <div className="day-card__date">
              <strong>{date}</strong>
              <div>
                <span>{month}</span>
                <small>{weekday}</small>
              </div>
            </div>
            <div className="day-card__daily-context">
              <div className="day-card__bottom">
                <h2>
                  {showIntroduction
                    ? ru.home.firstVisitTitle
                    : ru.home.greeting(profile.displayName)}
                </h2>
                <p>{showIntroduction ? ru.home.firstVisitBenefit : ru.home.heroBody}</p>
                <HeroAffirmation />
                {showIntroduction ? (
                  <>
                    <div className="first-visit-actions">
                      <Link className="button button--light first-visit-cta" to="/profile">
                        <UserRound size={20} aria-hidden="true" />
                        {ru.home.setupProfile}
                      </Link>
                      <button
                        className="first-visit-skip"
                        type="button"
                        disabled={saving || conflict}
                        onClick={() => {
                          void dismissWelcome().catch(() => undefined);
                        }}
                      >
                        {ru.home.skipProfile}
                      </button>
                    </div>
                    <p className="first-visit-optional">{ru.home.profileOptional}</p>
                  </>
                ) : (
                  <Link className="button button--light button--small" to="/profile">
                    <UserRound size={16} aria-hidden="true" />
                    {ru.home.openProfile}
                  </Link>
                )}
              </div>
            </div>
          </div>
          <div className="orbit-art" aria-hidden="true">
            <div className="orbit-art__halo" />
            <motion.div
              className="orbit-art__ring orbit-art__ring--one"
              initial={reduced ? false : { rotate: -25 }}
              animate={{ rotate: 0 }}
              transition={{ duration: 1.5, ease: 'easeOut' }}
            >
              <span />
            </motion.div>
            <div className="orbit-art__ring orbit-art__ring--two" />
            <div className="orbit-art__ring orbit-art__ring--three" />
            <div className="orbit-art__planet">
              <span />
            </div>
            <div className="orbit-art__star orbit-art__star--one">✦</div>
            <div className="orbit-art__star orbit-art__star--two">✧</div>
            <span className="orbit-art__dot" />
          </div>
        </section>
        <Card className="profile-summary">
          <div className="card__kicker">
            <span>{ru.home.profileTitle}</span>
            <UserRound size={18} aria-hidden="true" />
          </div>
          <div className="profile-summary__identity">
            <Avatar src={avatarUrl} name={profile.displayName} size="large" />
            <div>
              <h2>{profile.displayName || ru.home.profilePlaceholder}</h2>
              <p>{ru.home.completed(completed)}</p>
            </div>
          </div>
          <div
            className="completion-track"
            role="progressbar"
            aria-label={ru.home.completeLabel}
            aria-valuenow={completed}
            aria-valuemin={0}
            aria-valuemax={4}
          >
            <span style={{ width: `${completed * 25}%` }} />
          </div>
          <ul className="profile-checklist">
            {details.map((detail) => (
              <li key={detail.label} className={detail.filled ? 'is-complete' : ''}>
                {detail.filled ? (
                  <CheckCheck size={16} aria-hidden="true" />
                ) : (
                  <Circle size={15} aria-hidden="true" />
                )}
                <span>{detail.label}</span>
              </li>
            ))}
          </ul>
          <Link to="/profile" className="text-link">
            {completed ? ru.common.edit : ru.home.openProfile}
          </Link>
        </Card>
        <OverviewAgenda />
        <Card className="interests-card">
          <div className="card__kicker">
            <span>{ru.home.interestsTitle}</span>
            <Sparkles size={18} aria-hidden="true" />
          </div>
          <h2>{ru.home.interestsHint}</h2>
          {interests.length ? (
            <div className="interest-cloud">
              {interests.map((interest, index) => (
                <span className={`interest-tag interest-tag--${index % 3}`} key={interest.id}>
                  {interest.label}
                </span>
              ))}
            </div>
          ) : (
            <p className="muted interests-card__empty">{ru.home.noInterests}</p>
          )}
          <Link className="text-link" to="/profile">
            {interests.length ? ru.home.editInterests : ru.home.chooseInterests}
          </Link>
        </Card>
        <Card className="appearance-card">
          <span className="feature-icon">
            <Palette size={22} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <h2>{ru.home.appearanceTitle}</h2>
          <p>{ru.home.appearanceHint}</p>
          <div className="accent-swatches" role="group" aria-label={ru.settings.accentLegend}>
            {(['violet', 'blue', 'teal', 'rose'] as const).map((accent) => (
              <button
                key={accent}
                type="button"
                className={`accent-swatch accent-swatch--${accent}`}
                aria-label={ru.settings.accents[accent]}
                aria-pressed={settings.accent === accent}
                disabled={saving || conflict}
                onClick={() => {
                  void updateSettings({ ...settings, accent }).catch(() => undefined);
                }}
              >
                {settings.accent === accent && <Check size={17} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <Link className="text-link" to="/settings">
            {ru.home.appearanceLink}
          </Link>
        </Card>
        <Card className="privacy-card">
          <div className="privacy-card__illustration" aria-hidden="true">
            <span />
            <LockKeyhole size={28} strokeWidth={1.4} />
          </div>
          <div>
            <h2>{ru.home.privacyTitle}</h2>
            <p>{ru.home.privacyHint}</p>
            <Link to="/settings" className="text-link">
              {ru.home.privacyLink}
            </Link>
          </div>
        </Card>
      </div>
      <DailyWidgets />
      <p className="home-note">{ru.home.smallNote}</p>
      <NewsPreview />
    </div>
  );
}
