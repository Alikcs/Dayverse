import { expect, test, type Page } from '@playwright/test';
import { NEWS_FIXTURE_PAYLOAD, NEWS_FIXTURE_TITLES } from '../src/test/fixtures/news';

const API = 'https://api.spaceflightnewsapi.net/**';
const errors: string[] = [];
const pageErrors: string[] = [];
const otherRequests: string[] = [];
let expectedConsole: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  pageErrors.length = 0;
  otherRequests.length = 0;
  expectedConsole = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['localhost', '127.0.0.1', 'api.spaceflightnewsapi.net'].includes(url.hostname))
      otherRequests.push(request.url());
  });
  await page.clock.install({ time: new Date('2026-12-13T09:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.afterEach(() => {
  expect(pageErrors, 'Нет ошибок JavaScript').toEqual([]);
  expect(otherRequests, 'Нет посторонних запросов').toEqual([]);
  expect(errors, 'Только точные ожидаемые browser-диагностики искусственного offline').toEqual(
    expectedConsole,
  );
});

function source(page: Page) {
  return page.getByRole('region', { name: 'Источник новостей', exact: true });
}

test('отключение интернета сохраняет кеш и личные отметки, возврат сети восстанавливает источник', async ({
  page,
  context,
}) => {
  let requests = 0;
  const respond = () =>
    context.route(API, (route) => {
      requests++;
      return route.fulfill({ json: NEWS_FIXTURE_PAYLOAD });
    });
  await respond();
  await page.goto('/#/news');
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  const title = NEWS_FIXTURE_TITLES[0];
  const article = page.getByRole('article', { name: title, exact: true });
  await expect(article).toBeVisible();
  await article.getByRole('button', { name: `В избранное: ${title}`, exact: true }).click();
  await expect(
    article.getByRole('button', { name: `Убрать из избранного: ${title}`, exact: true }),
  ).toBeEnabled();
  await page.clock.fastForward(61_000);

  // The actual browser goes offline; only the initial and recovery responses are test fixtures.
  await context.unroute(API);
  await context.setOffline(true);
  expectedConsole = [
    'Failed to load resource: net::ERR_INTERNET_DISCONNECTED',
    'Failed to load resource: net::ERR_INTERNET_DISCONNECTED',
  ];
  await source(page).getByRole('button', { name: 'Обновить новости', exact: true }).click();
  await expect(source(page).getByRole('alert')).toContainText('Не удалось связаться с источником');
  await expect(source(page)).toContainText(
    'Не удалось обновить новости. Показана сохранённая копия.',
  );
  await expect(page.getByRole('article')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Избранное', exact: true }).click();
  await expect(article).toBeVisible();
  await expect(
    article.getByRole('button', { name: `Убрать из избранного: ${title}`, exact: true }),
  ).toBeEnabled();
  expect(requests).toBe(1);

  await respond();
  await context.setOffline(false);
  await source(page).getByRole('button', { name: 'Повторить загрузку', exact: true }).click();
  await expect(source(page).getByRole('alert')).toHaveCount(0);
  await expect(source(page)).toContainText('Получено');
  await expect(article).toBeVisible();
  expect(requests).toBe(2);
});

test('отзыв согласия отменяет загрузку и не принимает запоздалый результат', async ({
  page,
  context,
}) => {
  let requests = 0;
  let release: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route(API, async (route) => {
    requests++;
    if (requests === 1) await pending;
    // Completing a route after AbortController cancellation must not restore the disabled feed.
    await route.fulfill({ json: NEWS_FIXTURE_PAYLOAD });
  });
  await page.goto('/#/news');
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(source(page).getByRole('status')).toContainText('Загружаем публикации');
  await expect(
    source(page).getByRole('button', { name: 'Отключить источник', exact: true }),
  ).toBeEnabled();
  await source(page).getByRole('button', { name: 'Отключить источник', exact: true }).click();
  release();
  await expect(
    source(page).getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  await expect(source(page)).toContainText('Внешний источник отключён');
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('dayverse:/:news-consent'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('dayverse:/:news-cache'))).toBeNull();
  await page.reload();
  await expect(
    source(page).getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  expect(requests).toBe(1);
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(requests).toBe(2);
});
