export const INTERESTS = [
  { id: 'technology', label: 'Технологии' },
  { id: 'science', label: 'Наука' },
  { id: 'space', label: 'Космос' },
  { id: 'business', label: 'Бизнес' },
  { id: 'learning', label: 'Обучение' },
  { id: 'health', label: 'Здоровье' },
  { id: 'creativity', label: 'Творчество' },
  { id: 'finance', label: 'Финансы' },
  { id: 'career', label: 'Карьера' },
  { id: 'family', label: 'Семья' },
  { id: 'travel', label: 'Путешествия' },
  { id: 'sport', label: 'Спорт' },
  { id: 'culture', label: 'Культура' },
] as const;

export function parseLocalDate(value: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1] ? { year, month, day } : null;
}

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('ru-RU', { timeZone: value }).format();
    return value.length > 0 && value.length <= 100;
  } catch {
    return false;
  }
}

export function getDefaultTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isValidTimeZone(zone) ? zone : 'UTC';
}

export function getToday(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function getAge(birthDate: string | null, today: string): number | null {
  if (!birthDate) return null;
  const birth = parseLocalDate(birthDate);
  const current = parseLocalDate(today);
  if (!birth || !current || birthDate > today) return null;
  const birthdayPending =
    current.month < birth.month || (current.month === birth.month && current.day < birth.day);
  return current.year - birth.year - Number(birthdayPending);
}

const ZODIAC = [
  { id: 'capricorn', label: 'Козерог', symbol: '♑', from: 1222 },
  { id: 'sagittarius', label: 'Стрелец', symbol: '♐', from: 1122 },
  { id: 'scorpio', label: 'Скорпион', symbol: '♏', from: 1023 },
  { id: 'libra', label: 'Весы', symbol: '♎', from: 923 },
  { id: 'virgo', label: 'Дева', symbol: '♍', from: 823 },
  { id: 'leo', label: 'Лев', symbol: '♌', from: 723 },
  { id: 'cancer', label: 'Рак', symbol: '♋', from: 621 },
  { id: 'gemini', label: 'Близнецы', symbol: '♊', from: 521 },
  { id: 'taurus', label: 'Телец', symbol: '♉', from: 420 },
  { id: 'aries', label: 'Овен', symbol: '♈', from: 321 },
  { id: 'pisces', label: 'Рыбы', symbol: '♓', from: 219 },
  { id: 'aquarius', label: 'Водолей', symbol: '♒', from: 120 },
] as const;

export function getZodiac(
  birthDate: string | null,
): { id: string; label: string; symbol: string } | null {
  const date = birthDate ? parseLocalDate(birthDate) : null;
  if (!date) return null;
  const key = date.month * 100 + date.day;
  const sign = ZODIAC.find((item) => key >= item.from) ?? ZODIAC[0];
  return { id: sign.id, label: sign.label, symbol: sign.symbol };
}
