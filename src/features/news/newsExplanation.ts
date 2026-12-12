import type { NewsAction, NewsCategoryId } from '../../domain/newsTypes';
import { NEWS_CATEGORIES } from '../../domain/newsTypes';
import type { NewsExplanation } from '../../domain/recommendations';
import { news as copy } from '../../shared/i18n/news';

export const recommendationNumber = (value: number) =>
  new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Object.is(value, -0) ? 0 : value);

export const newsCategoryLabel = (id: NewsCategoryId) =>
  NEWS_CATEGORIES.find((item) => item.id === id)?.label ?? id;

export function recommendationReason(explanation: NewsExplanation): string {
  if (explanation.reason.kind === 'exploration') return copy.exploration;
  if (explanation.reason.kind === 'category' && explanation.reason.categoryId)
    return copy.categoryReason(newsCategoryLabel(explanation.reason.categoryId));
  return explanation.freshness > 0 ? copy.freshReason : copy.fallbackReason;
}

export function newsActionLabel(action: NewsAction): string {
  if (action.action === 'view') return 'Публикация открыта';
  if (action.action === 'bookmark')
    return action.value ? 'Добавлена в избранное' : 'Убрана из избранного';
  return action.value === 'like'
    ? 'Оценка «Интересно»'
    : action.value === 'dislike'
      ? 'Оценка «Не интересно»'
      : 'Оценка отменена';
}
