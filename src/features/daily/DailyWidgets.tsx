import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Dices, Info, Sparkles, Star, Sun } from 'lucide-react';
import { useApp } from '../../app/AppContext';
import { useDay } from '../../app/DayContext';
import { getHoroscope, getQuote, getTarotCard, ZODIAC_SIGNS } from '../../domain/daily';
import { getZodiac } from '../../domain/profile';
import { daily as copy } from '../../shared/i18n/daily';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';

function CardBack() {
  return (
    <svg className="tarot-card__art" viewBox="0 0 132 188" fill="none" aria-hidden="true">
      <rect x="8" y="8" width="116" height="172" rx="9" stroke="currentColor" opacity=".45" />
      <path d="M66 31 104 94 66 157 28 94 66 31Z" stroke="currentColor" opacity=".25" />
      <ellipse
        cx="66"
        cy="94"
        rx="43"
        ry="17"
        transform="rotate(-35 66 94)"
        stroke="currentColor"
        opacity=".55"
      />
      <circle cx="66" cy="94" r="26" stroke="currentColor" />
      <circle cx="66" cy="94" r="19" stroke="currentColor" opacity=".3" />
      <path d="m66 76 4 14 14 4-14 4-4 14-4-14-14-4 14-4 4-14Z" fill="currentColor" />
      <path
        d="m31 35 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6ZM102 140l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z"
        fill="currentColor"
        opacity=".7"
      />
      <circle cx="99" cy="45" r="2" fill="currentColor" />
      <circle cx="33" cy="142" r="1.5" fill="currentColor" />
      <path d="M54 21h24M54 167h24" stroke="currentColor" opacity=".6" />
    </svg>
  );
}

const PIPS: Record<number, number[]> = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

export function DailyWidgets({ includeQuote = false }: { includeQuote?: boolean }) {
  const { state, ensureDaily, drawTarot, rollDice, saving, conflict } = useApp();
  const { selectedDate } = useDay();
  const reduced = useReducedMotion();
  const selectId = useId();
  const [manualChoice, setManualChoice] = useState<{ date: string; signId: string } | null>(null);
  const [pending, setPending] = useState<{ date: string; kind: 'tarot' | 'dice' } | null>(null);
  const [failure, setFailure] = useState<{
    date: string;
    kind: 'tarot' | 'dice';
    message: string;
  } | null>(null);
  const [initializationFailure, setInitializationFailure] = useState<{
    date: string;
    signId: string;
    message: string;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const result = state.data.dailyResults.find((item) => item.date === selectedDate);
  const profileSign = getZodiac(state.data.profile.birthDate);
  const lastSignId = result?.horoscopes[result.horoscopes.length - 1]?.signId ?? '';
  const signId =
    profileSign?.id ?? (manualChoice?.date === selectedDate ? manualChoice.signId : lastSignId);
  const sign = ZODIAC_SIGNS.find((item) => item.id === signId);
  const horoscopeEntry = result?.horoscopes.find((item) => item.signId === signId);
  const horoscope = horoscopeEntry ? getHoroscope(horoscopeEntry.textId) : undefined;
  const quote = result ? getQuote(result.quoteId) : undefined;
  const tarot = result?.tarot ? getTarotCard(result.tarot.cardId) : undefined;
  const dice = result?.dice;
  const busy = saving || conflict || pending !== null;
  const error = failure?.date === selectedDate ? failure.message : null;
  const initializationError =
    initializationFailure?.date === selectedDate && initializationFailure.signId === signId
      ? initializationFailure.message
      : null;

  useEffect(() => {
    if (conflict) return;
    let active = true;
    setInitializationFailure(null);
    void ensureDaily(selectedDate, signId || null).catch((reason: unknown) => {
      if (active) {
        setInitializationFailure({
          date: selectedDate,
          signId,
          message: reason instanceof Error ? reason.message : copy.failed,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [selectedDate, signId, ensureDaily, conflict, retry]);

  const act = async (kind: 'tarot' | 'dice') => {
    if (busy) return;
    const date = selectedDate;
    setFailure(null);
    setPending({ date, kind });
    try {
      await (kind === 'tarot' ? drawTarot(date) : rollDice(date));
    } catch (reason) {
      setFailure({ date, kind, message: reason instanceof Error ? reason.message : copy.failed });
    } finally {
      setPending(null);
    }
  };

  return (
    <section
      className="daily-widgets"
      aria-label="Ежедневные ритуалы"
      aria-busy={!result && !initializationError}
    >
      {!includeQuote && (
        <div className="daily-widgets__heading">
          <h2>{copy.sectionTitle}</h2>
          <Link className="text-link" to="/daily">
            {copy.sectionLink}
          </Link>
        </div>
      )}
      {initializationError && (
        <div className="daily-widgets__initialization-error">
          <p className="daily-widget__error" role="alert">
            {initializationError}
          </p>
          <Button
            variant="secondary"
            size="small"
            disabled={busy}
            onClick={() => setRetry((value) => value + 1)}
          >
            {copy.retry}
          </Button>
        </div>
      )}
      <div className="daily-widgets__grid">
        {includeQuote && (
          <Card className="daily-widget daily-quote" aria-label={copy.quote.title}>
            <div className="card__kicker">
              <span>{copy.quote.title}</span>
              <Sun size={19} aria-hidden="true" />
            </div>
            <blockquote>{quote ? `«${quote.text}»` : copy.loading}</blockquote>
            <p className="daily-widget__rule">{copy.quote.rule}</p>
          </Card>
        )}

        <Card className="daily-widget daily-horoscope" aria-label={copy.horoscope.title}>
          <div className="card__kicker">
            <span>{copy.horoscope.title}</span>
            <Star size={18} aria-hidden="true" />
          </div>
          <div className="daily-widget__heading">
            <h2>{copy.horoscope.kicker}</h2>
          </div>
          <div className="daily-widget__body">
            {profileSign ? (
              <div className="daily-sign">
                <span className="daily-sign__symbol" aria-hidden="true">
                  {profileSign.symbol}
                </span>
                <p className="daily-sign__source">
                  {copy.horoscope.profileSign(profileSign.label)}
                </p>
              </div>
            ) : (
              <div className="daily-sign-select">
                <label htmlFor={selectId}>{copy.horoscope.signLabel}</label>
                <select
                  id={selectId}
                  value={signId}
                  disabled={busy}
                  onChange={(event) =>
                    setManualChoice({ date: selectedDate, signId: event.target.value })
                  }
                >
                  <option value="">{copy.horoscope.select}</option>
                  {ZODIAC_SIGNS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.symbol} {item.label}
                    </option>
                  ))}
                </select>
                <small>{copy.horoscope.manualHint}</small>
              </div>
            )}
            {horoscope ? (
              <p className="daily-horoscope__text" aria-live="polite">
                {horoscope.text}
              </p>
            ) : (
              <p className="daily-widget__empty">{sign ? copy.loading : copy.horoscope.empty}</p>
            )}
          </div>
          <p className="daily-widget__rule">{copy.horoscope.rule}</p>
        </Card>

        <Card className="daily-widget daily-tarot" aria-label={copy.tarot.title}>
          <div className="card__kicker">
            <span>{copy.tarot.title}</span>
            <Sparkles size={18} aria-hidden="true" />
          </div>
          <div className="daily-widget__heading">
            <h2>{copy.tarot.kicker}</h2>
          </div>
          <div className="daily-widget__body" aria-live="polite">
            <div className="daily-tarot__stage">
              {tarot ? (
                <motion.div
                  className="tarot-card"
                  key={`${selectedDate}-${tarot.id}`}
                  initial={reduced ? false : { rotateY: 180 }}
                  animate={{ rotateY: 0 }}
                  transition={{ duration: reduced ? 0 : 0.65, ease: 'easeOut' }}
                >
                  <div className="tarot-card__face tarot-card__back" aria-hidden="true">
                    <CardBack />
                  </div>
                  <div className="tarot-card__face tarot-card__front">
                    <span className="tarot-card__symbol" aria-hidden="true">
                      {tarot.symbol}
                    </span>
                    <h3>{tarot.name}</h3>
                    <small>Dayverse</small>
                  </div>
                </motion.div>
              ) : (
                <div className="tarot-card tarot-card--unrevealed">
                  <CardBack />
                </div>
              )}
            </div>
            {tarot ? (
              <p className="daily-tarot__meaning">{tarot.meaning}</p>
            ) : (
              <p className="daily-widget__empty">
                <strong>{copy.tarot.empty}</strong>
                {copy.tarot.hint}
              </p>
            )}
          </div>
          {tarot ? (
            <p className="daily-tarot__saved">
              <Check size={16} aria-hidden="true" />
              {copy.tarot.saved}
            </p>
          ) : (
            <Button disabled={busy || !result} onClick={() => void act('tarot')}>
              <Sparkles size={17} aria-hidden="true" />
              {pending?.date === selectedDate && pending.kind === 'tarot'
                ? copy.tarot.drawing
                : copy.tarot.draw}
            </Button>
          )}
          {error && failure?.kind === 'tarot' && (
            <p className="daily-widget__error" role="alert">
              {error}
            </p>
          )}
          <p className="daily-widget__rule">{copy.tarot.rule}</p>
        </Card>

        <Card className="daily-widget daily-dice" aria-label={copy.dice.title}>
          <div className="card__kicker">
            <span>{copy.dice.title}</span>
            <Dices size={19} aria-hidden="true" />
          </div>
          <div className="daily-widget__heading">
            <h2>{copy.dice.kicker}</h2>
          </div>
          <div className="daily-widget__body" aria-live="polite">
            <div className="daily-dice__stage" aria-hidden="true">
              <motion.div
                className={`daily-dice__cube ${!dice ? 'daily-dice__cube--empty' : ''}`}
                key={`${selectedDate}-${dice?.rollCount ?? 0}`}
                initial={reduced || !dice ? false : { rotate: -35, scale: 0.8 }}
                animate={{ rotate: -9, scale: 1 }}
                transition={{ duration: reduced ? 0 : 0.35, ease: 'easeOut' }}
              >
                {dice ? (
                  PIPS[dice.value].map((position) => (
                    <span
                      className="daily-dice__pip"
                      key={position}
                      style={{
                        gridColumn: ((position - 1) % 3) + 1,
                        gridRow: Math.ceil(position / 3),
                      }}
                    />
                  ))
                ) : (
                  <Dices size={37} strokeWidth={1.2} />
                )}
              </motion.div>
            </div>
            {dice ? (
              <>
                <div className="daily-dice__result">
                  <span>{copy.dice.result}:</span>
                  <output aria-label={copy.dice.result}>{dice.value}</output>
                </div>
                <p className="daily-dice__count">{copy.dice.count(dice.rollCount)}</p>
              </>
            ) : (
              <p className="daily-widget__empty">
                <strong>{copy.dice.empty}</strong>
                {copy.dice.hint}
              </p>
            )}
          </div>
          <Button disabled={busy || !result} onClick={() => void act('dice')}>
            <Dices size={18} aria-hidden="true" />
            {pending?.date === selectedDate && pending.kind === 'dice'
              ? copy.dice.rolling
              : dice
                ? copy.dice.reroll
                : copy.dice.roll}
          </Button>
          {error && failure?.kind === 'dice' && (
            <p className="daily-widget__error" role="alert">
              {error}
            </p>
          )}
          <p className="daily-widget__rule">{copy.dice.rule}</p>
        </Card>
      </div>
      <p className="daily-widgets__disclaimer">
        <Info size={16} aria-hidden="true" />
        {copy.disclaimer}
      </p>
    </section>
  );
}
