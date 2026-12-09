import { DEFAULT_PRODUCT_NAME } from '../domain/constants';

export const appConfig = {
  defaultName: DEFAULT_PRODUCT_NAME,
  version: '0.2.0',
  locale: 'ru-RU',
  stage: 2,
} as const;
