import { expect, test } from '@playwright/test';
import { NEWS_FIXTURE_PAYLOAD, NEWS_FIXTURE_TITLES } from '../src/test/fixtures/news';

const errors: string[] = [];
const expectedErrors: string[] = [];
const external: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  expectedErrors.length = 0;
  external.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    const host = new URL(request.url()).hostname;
    if (!['127.0.0.1', 'localhost', 'api.spaceflightnewsapi.net'].includes(host))
      external.push(request.url());
  });
  await page.clock.install({ time: new Date('2026-12-12T09:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test.afterEach(() => {
  expect(errors, 'Только явно ожидаемые HTTP-диагностики искусственного сбоя').toEqual(
    expectedErrors,
  );
  expect(external, 'Нет посторонних запросов').toEqual([]);
});

test('календарь, привычка и ритуалы делят дату и сохраняются в подпапке Pages', async ({
  page,
}) => {
  await page.goto('/test-repo/#/habits');
  await page.getByRole('button', { name: 'Добавить привычку', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Новая привычка', exact: true });
  await form.getByLabel('Название привычки', { exact: true }).fill('Тест подпапки: чтение');
  await form.getByLabel('Дата начала', { exact: true }).fill('2026-12-01');
  await form.getByRole('button', { name: 'Сохранить привычку', exact: true }).click();
  await expect(form).not.toBeVisible();
  await page.getByLabel('Выбранная дата', { exact: true }).fill('2026-12-11');
  const check = page.getByRole('checkbox', {
    name: 'Выполнено: Тест подпапки: чтение',
    exact: true,
  });
  await expect(check).toBeEnabled();
  await check.click();
  await expect(check).toBeChecked();
  await expect(check).toBeEnabled();
  await page.goto('/test-repo/#/daily');
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue('2026-12-11');
  const tarot = page.getByRole('region', { name: 'Карта Таро', exact: true });
  await expect(tarot.getByRole('button', { name: 'Выбрать карту', exact: true })).toBeEnabled();
  await tarot.getByRole('button', { name: 'Выбрать карту', exact: true }).click();
  const drawn = tarot.getByRole('heading', { level: 3 });
  await expect(drawn).toBeVisible();
  const title = await drawn.innerText();
  await page.reload();
  await expect(drawn).toHaveText(title);
  await page.goto('/test-repo/#/calendar');
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue('2026-12-11');
  await expect(check).toBeChecked();
  await page.goto('/#/habits');
  await expect(
    page.getByRole('heading', { name: 'То, что становится привычкой.', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('article', { name: 'Тест подпапки: чтение', exact: true }),
  ).toHaveCount(0);
  await page.goto('/test-repo/#/habits');
  await expect(check).toBeChecked();
});

test('новости, consent, избранное и адаптация изолированы путём публикации', async ({
  page,
  context,
}) => {
  let requests = 0;
  await context.route('https://api.spaceflightnewsapi.net/**', (route) => {
    requests++;
    return route.fulfill({ json: NEWS_FIXTURE_PAYLOAD });
  });
  await page.goto('/test-repo/#/news');
  const source = page.getByRole('region', { name: 'Источник новостей', exact: true });
  await source.getByRole('button', { name: 'Подключить новости', exact: true }).click();
  const article = page.getByRole('article', { name: NEWS_FIXTURE_TITLES[0], exact: true });
  await expect(article).toBeVisible();
  await article
    .getByRole('button', { name: `Интересно: ${NEWS_FIXTURE_TITLES[0]}`, exact: true })
    .click();
  await expect(
    article.getByRole('button', { name: `Интересно: ${NEWS_FIXTURE_TITLES[0]}`, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await article
    .getByRole('button', { name: `В избранное: ${NEWS_FIXTURE_TITLES[0]}`, exact: true })
    .click();
  await expect(
    article.getByRole('button', {
      name: `Убрать из избранного: ${NEWS_FIXTURE_TITLES[0]}`,
      exact: true,
    }),
  ).toBeEnabled();
  await page.reload();
  await expect(
    article.getByRole('button', { name: `Интересно: ${NEWS_FIXTURE_TITLES[0]}`, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(requests).toBe(1);
  await page.goto('/#/news');
  await expect(
    source.getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(requests).toBe(1);
  await page.goto('/test-repo/#/news');
  await expect(
    article.getByRole('button', {
      name: `Убрать из избранного: ${NEWS_FIXTURE_TITLES[0]}`,
      exact: true,
    }),
  ).toBeEnabled();
  expect(requests).toBe(1);
});

test('Retry-After останавливает также автоматические проверки источника', async ({
  page,
  context,
}) => {
  expectedErrors.push(
    'Failed to load resource: the server responded with a status of 429 (Too Many Requests)',
  );
  let requests = 0;
  await context.route('https://api.spaceflightnewsapi.net/**', (route) => {
    requests++;
    return requests === 1
      ? route.fulfill({
          status: 429,
          headers: { 'Retry-After': '300', 'Access-Control-Expose-Headers': 'Retry-After' },
          json: { detail: 'TEST FIXTURE rate limit' },
        })
      : route.fulfill({ json: NEWS_FIXTURE_PAYLOAD });
  });
  await page.goto('/#/news');
  const source = page.getByRole('region', { name: 'Источник новостей', exact: true });
  await source.getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(source.getByRole('alert')).toContainText('ограничил запросы');
  await expect(
    source.getByRole('button', { name: 'Повторить загрузку', exact: true }),
  ).toBeDisabled();
  await page.clock.fastForward(240_000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(requests).toBe(1);
  await page.clock.fastForward(61_000);
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(requests).toBe(2);
});

for (const width of [320, 768, 1024]) {
  test(`новые экраны в обеих темах без прокрутки страницы: ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      for (const route of ['calendar', 'habits', 'daily', 'news', 'news/preferences']) {
        await page.goto(`/#/${route}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
      }
    }
  });
}
