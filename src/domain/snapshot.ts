import { z } from 'zod';
import type { Profile, Settings, Snapshot } from './models';
import {
  getDefaultTimeZone,
  getToday,
  INTERESTS,
  isValidTimeZone,
  parseLocalDate,
} from './profile';
import { DEFAULT_PRODUCT_NAME } from './constants';
import { eventSchema } from './calendar';
import { habitCheckSchema, habitSchema, isHabitScheduled } from './habits';
import { dailyResultSchema } from './daily';
import { createNewsState, newsStateSchema } from './news';

const safeText = (limit: number) =>
  z
    .string()
    .trim()
    .max(limit, `Не больше ${limit} символов`)
    .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Недопустимые символы');
const knownInterests = new Set<string>(INTERESTS.map((item) => item.id));

const profileSchema = z
  .object({
    displayName: safeText(60),
    birthDate: z
      .string()
      .refine((value) => parseLocalDate(value) !== null, 'Некорректная дата рождения')
      .nullable(),
    avatarAssetId: z.string().uuid().nullable(),
    interestCategoryIds: z
      .array(z.string().refine((value) => knownInterests.has(value), 'Неизвестный интерес'))
      .max(INTERESTS.length)
      .refine((values) => new Set(values).size === values.length, 'Интересы не должны повторяться'),
  })
  .strict();

const settingsSchema = z
  .object({
    productDisplayName: safeText(40).refine(
      (value) => value.length > 0,
      'Укажите название пространства',
    ),
    theme: z.enum(['light', 'dark', 'system']),
    accent: z.enum(['violet', 'blue', 'teal', 'rose']),
    locale: z.literal('ru-RU'),
    timeZone: z.string().refine(isValidTimeZone, 'Неизвестный часовой пояс'),
  })
  .strict();

const legacySnapshotSchema = z
  .object({
    schemaVersion: z.literal(1),
    revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    updatedAt: z.string().datetime(),
    installationId: z.string().uuid(),
    data: z
      .object({
        profile: profileSchema,
        settings: settingsSchema,
        onboardingDismissed: z.boolean(),
      })
      .strict(),
  })
  .strict();

const version2SnapshotSchema = legacySnapshotSchema.extend({
  schemaVersion: z.literal(2),
  data: legacySnapshotSchema.shape.data.extend({
    events: z.array(eventSchema).max(5000),
    habits: z.array(habitSchema).max(500),
    habitChecks: z.array(habitCheckSchema).max(100_000),
  }),
});

const version3SnapshotSchema = version2SnapshotSchema.extend({
  schemaVersion: z.literal(3),
  data: version2SnapshotSchema.shape.data.extend({
    dailyResults: z.array(dailyResultSchema).max(5000),
  }),
});

const snapshotSchema = version3SnapshotSchema.extend({
  schemaVersion: z.literal(4),
  data: version3SnapshotSchema.shape.data.extend({ newsState: newsStateSchema }),
});

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validateProfile(profile: Profile, timeZone: string, now = new Date()): Profile {
  const parsed = profileSchema.safeParse(profile);
  if (!parsed.success)
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Проверьте данные профиля');
  if (parsed.data.birthDate && parsed.data.birthDate > getToday(timeZone, now)) {
    throw new ValidationError('Дата рождения не может быть в будущем');
  }
  return parsed.data;
}

export function validateSettings(settings: Settings): Settings {
  const parsed = settingsSchema.safeParse(settings);
  if (!parsed.success)
    throw new ValidationError(parsed.error.issues[0]?.message ?? 'Проверьте настройки');
  return parsed.data;
}

export function validateSnapshot(value: unknown, now = new Date()): Snapshot {
  if (
    value &&
    typeof value === 'object' &&
    'schemaVersion' in value &&
    value.schemaVersion !== 1 &&
    value.schemaVersion !== 2 &&
    value.schemaVersion !== 3 &&
    value.schemaVersion !== 4
  ) {
    throw new ValidationError('Версия данных не поддерживается. Исходные данные сохранены.');
  }
  let canonical = value;
  if (value && typeof value === 'object' && 'schemaVersion' in value && value.schemaVersion === 1) {
    const legacy = legacySnapshotSchema.safeParse(value);
    if (!legacy.success)
      throw new ValidationError(
        'Структура прежних локальных данных повреждена. Исходные данные сохранены.',
      );
    canonical = {
      ...legacy.data,
      schemaVersion: 2,
      data: { ...legacy.data.data, events: [], habits: [], habitChecks: [] },
    };
  }
  if (
    canonical &&
    typeof canonical === 'object' &&
    'schemaVersion' in canonical &&
    canonical.schemaVersion === 2
  ) {
    const version2 = version2SnapshotSchema.safeParse(canonical);
    if (!version2.success)
      throw new ValidationError(
        'Структура прежних локальных данных повреждена. Исходные данные сохранены.',
      );
    canonical = {
      ...version2.data,
      schemaVersion: 3,
      data: { ...version2.data.data, dailyResults: [] },
    };
  }
  if (
    canonical &&
    typeof canonical === 'object' &&
    'schemaVersion' in canonical &&
    canonical.schemaVersion === 3
  ) {
    const version3 = version3SnapshotSchema.safeParse(canonical);
    if (!version3.success)
      throw new ValidationError(
        'Структура прежних локальных данных повреждена. Исходные данные сохранены.',
      );
    canonical = {
      ...version3.data,
      schemaVersion: 4,
      data: { ...version3.data.data, newsState: createNewsState(version3.data.updatedAt) },
    };
  }
  const parsed = snapshotSchema.safeParse(canonical);
  if (!parsed.success)
    throw new ValidationError('Структура локальных данных повреждена. Исходные данные сохранены.');
  validateProfile(parsed.data.data.profile, parsed.data.data.settings.timeZone, now);
  const { events, habits, habitChecks, dailyResults } = parsed.data.data;
  if (
    new Set(events.map((event) => event.id)).size !== events.length ||
    new Set(habits.map((habit) => habit.id)).size !== habits.length
  )
    throw new ValidationError('Повторяющиеся идентификаторы записей. Исходные данные сохранены.');
  if (new Set(dailyResults.map((result) => result.date)).size !== dailyResults.length)
    throw new ValidationError('Повторяющиеся результаты дня. Исходные данные сохранены.');
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const pairs = new Set<string>();
  const today = getToday(parsed.data.data.settings.timeZone, now);
  for (const check of habitChecks) {
    const habit = byId.get(check.habitId);
    const pair = `${check.habitId}|${check.date}`;
    const completionInstant = new Date(check.completedAt);
    const lastAllowedDate = check.timeZoneAtCompletion
      ? getToday(check.timeZoneAtCompletion, completionInstant)
      : today;
    const futureInstant =
      check.timeZoneAtCompletion !== undefined && completionInstant.getTime() > now.getTime();
    if (
      !habit ||
      pairs.has(pair) ||
      check.date > lastAllowedDate ||
      futureInstant ||
      !isHabitScheduled(habit, check.date)
    )
      throw new ValidationError(
        'История привычек содержит неверную дату, ссылку или повтор. Исходные данные сохранены.',
      );
    pairs.add(pair);
  }
  return parsed.data;
}

export function createSnapshot(now = new Date(), installationId = crypto.randomUUID()): Snapshot {
  return {
    schemaVersion: 4,
    revision: 0,
    updatedAt: now.toISOString(),
    installationId,
    data: {
      profile: { displayName: '', birthDate: null, avatarAssetId: null, interestCategoryIds: [] },
      settings: {
        productDisplayName: DEFAULT_PRODUCT_NAME,
        theme: 'system',
        accent: 'violet',
        locale: 'ru-RU',
        timeZone: getDefaultTimeZone(),
      },
      onboardingDismissed: false,
      events: [],
      habits: [],
      habitChecks: [],
      dailyResults: [],
      newsState: createNewsState(now.toISOString()),
    },
  };
}
