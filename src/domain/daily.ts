import { z } from 'zod';
import { localDateSchema } from './calendar';
import type { DailyResult } from './models';

export type { DailyResult } from './models';

// Original local texts for entertainment and reflection. Stable IDs belong to content version 1.
export const QUOTES = [
  { id: 'step', text: 'Один небольшой шаг сегодня тоже меняет маршрут.' },
  { id: 'pace', text: 'Выбирайте темп, в котором остаётся место для дыхания.' },
  { id: 'attention', text: 'То, чему вы уделите внимание, станет заметнее.' },
  { id: 'begin', text: 'Начать можно с того места, где вы сейчас.' },
  { id: 'pause', text: 'Пауза помогает услышать собственные мысли.' },
  { id: 'curiosity', text: 'Оставьте сегодня немного места любопытству.' },
  { id: 'kindness', text: 'Доброе слово себе может стать хорошим началом дня.' },
  { id: 'enough', text: 'Выберите посильное дело и позвольте ему быть достаточным.' },
  { id: 'detail', text: 'В привычном дне можно заметить новую деталь.' },
  { id: 'question', text: 'Хороший вопрос иногда полезнее поспешного ответа.' },
  { id: 'rest', text: 'Отдых — часть вашего пути, и ему тоже нужно место.' },
  { id: 'choice', text: 'Сегодня можно выбрать то, что поддержит именно вас.' },
  { id: 'listen', text: 'Прислушайтесь к себе прежде, чем наполнять день делами.' },
  { id: 'practice', text: 'Небольшое повторение делает новое чуть более знакомым.' },
  { id: 'space', text: 'Освободите немного пространства для того, что вам интересно.' },
  { id: 'support', text: 'Поддержку можно и предложить, и принять.' },
  { id: 'draft', text: 'Первая попытка может быть черновиком.' },
  { id: 'notice', text: 'Заметьте то, что уже получилось, даже если это мелочь.' },
  { id: 'balance', text: 'Планы можно менять, сохраняя бережное отношение к себе.' },
  { id: 'joy', text: 'Для маленькой радости не обязательно ждать особого повода.' },
  { id: 'focus', text: 'Одно дело за раз — тоже достойный план.' },
  { id: 'learn', text: 'Новое знание начинается с разрешения чего-то не знать.' },
  { id: 'warmth', text: 'Добавьте в день жест заботы, который вам по силам.' },
  { id: 'direction', text: 'Свериться со своим направлением можно в любой момент.' },
] as const;

export const TAROT_CARDS = [
  {
    id: 'fool',
    name: 'Шут',
    symbol: '✧',
    meaning: 'Символ первого шага. Подумайте, что хочется попробовать из простого любопытства.',
  },
  {
    id: 'magician',
    name: 'Маг',
    symbol: '∞',
    meaning: 'Символ умения. Вспомните один навык, который уже помогает вам воплощать идеи.',
  },
  {
    id: 'priestess',
    name: 'Верховная Жрица',
    symbol: '☾',
    meaning: 'Символ тишины. Дайте себе время сформулировать мысль до разговора о ней.',
  },
  {
    id: 'empress',
    name: 'Императрица',
    symbol: '❀',
    meaning: 'Символ заботы. Какую часть повседневности хочется сделать уютнее?',
  },
  {
    id: 'emperor',
    name: 'Император',
    symbol: '▣',
    meaning: 'Символ опоры. Выберите одно понятное правило, которое облегчит ваш день.',
  },
  {
    id: 'hierophant',
    name: 'Иерофант',
    symbol: '⌘',
    meaning:
      'Символ обмена опытом. Подумайте, чему вы готовы научиться или кого можете поддержать знанием.',
  },
  {
    id: 'lovers',
    name: 'Влюблённые',
    symbol: '♡',
    meaning: 'Символ близости и выбора. Какие ценности вам хочется учитывать в небольших решениях?',
  },
  {
    id: 'chariot',
    name: 'Колесница',
    symbol: '➶',
    meaning: 'Символ направления. Назовите ближайший шаг и решите, сколько сил готовы ему уделить.',
  },
  {
    id: 'strength',
    name: 'Сила',
    symbol: '✹',
    meaning:
      'Символ мягкой настойчивости. Вспомните случай, когда терпение оказалось вашей опорой.',
  },
  {
    id: 'hermit',
    name: 'Отшельник',
    symbol: '◈',
    meaning:
      'Символ личного пространства. Найдите несколько спокойных минут для собственных мыслей.',
  },
  {
    id: 'wheel',
    name: 'Колесо Фортуны',
    symbol: '◉',
    meaning:
      'Символ перемен. Что в привычном распорядке можно попробовать сделать иначе ради интереса?',
  },
  {
    id: 'justice',
    name: 'Справедливость',
    symbol: '⚖',
    meaning: 'Символ равновесия. Посмотрите, всем ли важным для вас делам достаётся внимание.',
  },
  {
    id: 'hanged-man',
    name: 'Повешенный',
    symbol: '◇',
    meaning:
      'Символ другого ракурса. Представьте знакомую ситуацию глазами доброжелательного наблюдателя.',
  },
  {
    id: 'death',
    name: 'Смерть',
    symbol: '❧',
    meaning:
      'Символ завершения главы. Подумайте, какую ненужную мелочь вы готовы оставить в прошлом.',
  },
  {
    id: 'temperance',
    name: 'Умеренность',
    symbol: '≈',
    meaning: 'Символ соразмерности. Какое небольшое изменение сделает ваш ритм комфортнее?',
  },
  {
    id: 'devil',
    name: 'Дьявол',
    symbol: '♢',
    meaning:
      'Символ привычных привязанностей. Заметьте автоматическое действие и спросите, подходит ли оно вам сейчас.',
  },
  {
    id: 'tower',
    name: 'Башня',
    symbol: 'ϟ',
    meaning: 'Символ пересмотра. Какая старая идея заслуживает спокойной проверки?',
  },
  {
    id: 'star',
    name: 'Звезда',
    symbol: '☆',
    meaning: 'Символ вдохновения. Сохраните мысль или образ, к которому хочется вернуться.',
  },
  {
    id: 'moon',
    name: 'Луна',
    symbol: '☽',
    meaning: 'Символ воображения. Отделите наблюдения от догадок и оставьте место творчеству.',
  },
  {
    id: 'sun',
    name: 'Солнце',
    symbol: '☀',
    meaning: 'Символ простых радостей. Что из доступного сегодня приносит вам удовольствие?',
  },
  {
    id: 'judgement',
    name: 'Суд',
    symbol: '♬',
    meaning: 'Символ осмысления. Вспомните недавний опыт и назовите то, чему он вас научил.',
  },
  {
    id: 'world',
    name: 'Мир',
    symbol: '◎',
    meaning:
      'Символ целостности. Отметьте завершённое дело и дайте себе почувствовать удовлетворение.',
  },
] as const;

export const HOROSCOPES = [
  {
    id: 'small-plan',
    text: 'Настроение этого дня — ясность. Попробуйте выбрать одно небольшое дело и придумать для него приятное начало.',
  },
  {
    id: 'new-angle',
    text: 'Тема дня — новый ракурс. Посмотрите на привычную задачу так, будто встречаете её впервые.',
  },
  {
    id: 'conversation',
    text: 'Пусть этот день станет поводом для тёплого разговора. Начать можно с простого вопроса о том, что радует собеседника.',
  },
  {
    id: 'quiet',
    text: 'Образ дня — тихая орбита. Несколько минут без лишнего шума помогут заметить собственное настроение.',
  },
  {
    id: 'creative',
    text: 'Сегодняшняя игровая подсказка — творчество. Сделайте что-нибудь небольшое, чему не нужна оценка окружающих.',
  },
  {
    id: 'order',
    text: 'Тема дня — свободное место. Наведите порядок в одном небольшом уголке, если вам хочется чуть больше простора.',
  },
  {
    id: 'learn',
    text: 'Образ дня — открытая страница. Выберите вопрос, на который интересно поискать ответ без спешки.',
  },
  {
    id: 'gratitude',
    text: 'Настроение дня — признательность. Заметьте чей-то полезный жест или собственное усилие и мысленно поблагодарите за него.',
  },
  {
    id: 'rhythm',
    text: 'Тема этого дня — свой ритм. Подберите посильное чередование занятий и пауз.',
  },
  {
    id: 'curiosity',
    text: 'Игровой ориентир дня — любопытство. Попробуйте заметить необычную деталь на знакомом маршруте.',
  },
  {
    id: 'connection',
    text: 'Образ дня — созвездие. Вспомните людей, рядом с которыми вам спокойно, и при желании напишите одному из них.',
  },
  {
    id: 'simple',
    text: 'Настроение дня — простота. Какое дело станет легче, если убрать из него один лишний шаг?',
  },
  {
    id: 'unfinished',
    text: 'Тема дня — незаконченная мысль. К ней можно вернуться с новым интересом или разрешить себе оставить её на потом.',
  },
  {
    id: 'care',
    text: 'Образ дня — маленькая гавань. Добавьте в распорядок знакомый жест заботы о себе.',
  },
  {
    id: 'listen',
    text: 'Игровая подсказка дня — внимание. Попробуйте дослушать мысль другого человека прежде, чем готовить ответ.',
  },
  {
    id: 'experiment',
    text: 'Тема дня — проба. Маленький безопасный эксперимент с привычным занятием может стать интересным опытом.',
  },
  {
    id: 'boundary',
    text: 'Настроение дня — бережность. Подумайте, сколько дел действительно помещается в ваш сегодняшний запас сил.',
  },
  {
    id: 'memory',
    text: 'Образ дня — памятная открытка. Вспомните приятный момент и одну деталь, благодаря которой он запомнился.',
  },
  {
    id: 'patience',
    text: 'Тема дня — терпение. Позвольте одному новому умению развиваться небольшими повторениями.',
  },
  {
    id: 'celebrate',
    text: 'Игровой ориентир дня — маленький праздник. Отметьте завершённую задачу доступным и приятным способом.',
  },
  {
    id: 'flexibility',
    text: 'Образ дня — гибкая траектория. Можно пересмотреть план, если ваши обстоятельства или желания изменились.',
  },
  {
    id: 'focus',
    text: 'Настроение дня — внимание к главному. Выберите короткий отрезок времени для одного дела без переключений.',
  },
  {
    id: 'wonder',
    text: 'Тема дня — удивление. Найдите в обычном окружении что-то красивое, чего раньше не замечали.',
  },
  {
    id: 'reflection',
    text: 'Образ дня — спокойное зеркало. В конце дня можно записать, что поддержало вас и что хочется изменить.',
  },
] as const;

export const ZODIAC_SIGNS = [
  { id: 'aries', label: 'Овен', symbol: '♈' },
  { id: 'taurus', label: 'Телец', symbol: '♉' },
  { id: 'gemini', label: 'Близнецы', symbol: '♊' },
  { id: 'cancer', label: 'Рак', symbol: '♋' },
  { id: 'leo', label: 'Лев', symbol: '♌' },
  { id: 'virgo', label: 'Дева', symbol: '♍' },
  { id: 'libra', label: 'Весы', symbol: '♎' },
  { id: 'scorpio', label: 'Скорпион', symbol: '♏' },
  { id: 'sagittarius', label: 'Стрелец', symbol: '♐' },
  { id: 'capricorn', label: 'Козерог', symbol: '♑' },
  { id: 'aquarius', label: 'Водолей', symbol: '♒' },
  { id: 'pisces', label: 'Рыбы', symbol: '♓' },
] as const;

export const getQuote = (id: string) => QUOTES.find((item) => item.id === id);
export const getTarotCard = (id: string) => TAROT_CARDS.find((item) => item.id === id);
export const getHoroscope = (id: string) => HOROSCOPES.find((item) => item.id === id);
const knownSigns = new Set<string>(ZODIAC_SIGNS.map((sign) => sign.id));

export const dailyResultSchema = z
  .object({
    date: localDateSchema,
    contentVersion: z.literal(1),
    quoteId: z.string().refine((id) => getQuote(id) !== undefined),
    horoscopes: z
      .array(
        z
          .object({
            signId: z.string().refine((id) => knownSigns.has(id)),
            textId: z.string().refine((id) => getHoroscope(id) !== undefined),
          })
          .strict(),
      )
      .max(ZODIAC_SIGNS.length)
      .refine(
        (items) => new Set(items.map((item) => item.signId)).size === items.length,
        'Знак зодиака не должен повторяться',
      ),
    tarot: z
      .object({
        cardId: z.string().refine((id) => getTarotCard(id) !== undefined),
        drawnAt: z.string().datetime(),
      })
      .strict()
      .nullable(),
    dice: z
      .object({
        value: z.union([
          z.literal(1),
          z.literal(2),
          z.literal(3),
          z.literal(4),
          z.literal(5),
          z.literal(6),
        ]),
        rollCount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        rolledAt: z.string().datetime(),
      })
      .strict()
      .nullable(),
  })
  .strict();

// FNV-1a uses fixed inputs rather than local time or browser randomness.
function seededIndex(seed: string, length: number): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % length;
}

function assertResult(result: DailyResult): void {
  if (!dailyResultSchema.safeParse(result).success) throw new Error('Проверьте результаты дня.');
}

function randomIndex(randomUnit: number, length: number, now: string): number {
  if (!Number.isFinite(randomUnit) || randomUnit < 0 || randomUnit >= 1)
    throw new Error('Случайное число должно быть от 0 включительно до 1 исключительно.');
  if (!z.string().datetime().safeParse(now).success)
    throw new Error('Некорректное время действия.');
  return Math.floor(randomUnit * length);
}

export function ensureDailyResult(
  existing: DailyResult | undefined,
  date: string,
  installationId: string,
  signId?: string | null,
): DailyResult {
  if (!localDateSchema.safeParse(date).success) throw new Error('Укажите действительную дату.');
  if (signId != null && !knownSigns.has(signId))
    throw new Error('Выберите известный знак зодиака.');
  if (existing) {
    assertResult(existing);
    if (existing.date !== date) throw new Error('Дата результата не совпадает с выбранной датой.');
  }
  const seed = `1|${installationId}|${date}`;
  const result: DailyResult = existing ?? {
    date,
    contentVersion: 1,
    quoteId: QUOTES[seededIndex(`${seed}|quote`, QUOTES.length)].id,
    horoscopes: [],
    tarot: null,
    dice: null,
  };
  if (signId == null || result.horoscopes.some((item) => item.signId === signId)) return result;
  return {
    ...result,
    horoscopes: [
      ...result.horoscopes,
      {
        signId,
        textId: HOROSCOPES[seededIndex(`${seed}|horoscope|${signId}`, HOROSCOPES.length)].id,
      },
    ],
  };
}

export function drawDailyTarot(result: DailyResult, randomUnit: number, now: string): DailyResult {
  assertResult(result);
  if (result.tarot) return result;
  const card = TAROT_CARDS[randomIndex(randomUnit, TAROT_CARDS.length, now)];
  return { ...result, tarot: { cardId: card.id, drawnAt: now } };
}

export function rollDailyDice(result: DailyResult, randomUnit: number, now: string): DailyResult {
  assertResult(result);
  const value = (randomIndex(randomUnit, 6, now) + 1) as NonNullable<DailyResult['dice']>['value'];
  const rollCount = (result.dice?.rollCount ?? 0) + 1;
  if (!Number.isSafeInteger(rollCount)) throw new Error('Достигнуто предельное число бросков.');
  return { ...result, dice: { value, rollCount, rolledAt: now } };
}
