import { DEFAULT_PRODUCT_NAME } from '../domain/constants';

export const appConfig = {
  defaultName: DEFAULT_PRODUCT_NAME,
  version: '1.0.0-rc.1',
  locale: 'ru-RU',
  stage: 3,
} as const;
