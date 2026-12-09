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

const snapshotSchema = z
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
  if (value && typeof value === 'object' && 'schemaVersion' in value && value.schemaVersion !== 1) {
    throw new ValidationError('Версия данных не поддерживается. Исходные данные сохранены.');
  }
  const parsed = snapshotSchema.safeParse(value);
  if (!parsed.success)
    throw new ValidationError('Структура локальных данных повреждена. Исходные данные сохранены.');
  validateProfile(parsed.data.data.profile, parsed.data.data.settings.timeZone, now);
  return parsed.data;
}

export function createSnapshot(now = new Date(), installationId = crypto.randomUUID()): Snapshot {
  return {
    schemaVersion: 1,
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
    },
  };
}
