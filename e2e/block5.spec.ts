import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { RECOMMENDATION_FIXTURE_PAYLOAD } from '../src/test/fixtures/news';

const ENDPOINT = 'https://api.spaceflightnewsapi.net/v4/articles/?limit=100&ordering=-published_at';
const [NEUTRAL, TECHNOLOGY, SCIENCE, BUSINESS, , , , OLDER] =
  RECOMMENDATION_FIXTURE_PAYLOAD.results;
const browserErrors: string[] = [];
const unexpectedRequests: string[] = [];
const providerRequests: Request[] = [];
const articleRequests: string[] = [];
let expectedArticleRequests = 0;

test.beforeEach(async ({ page, context }) => {
  browserErrors.length = 0;
  unexpectedRequests.length = 0;
  providerRequests.length = 0;
  articleRequests.length = 0;
  expectedArticleRequests = 0;
  const watch = (tab: Page) => {
    tab.on('pageerror', (error) => browserErrors.push(error.message));
    tab.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });
  };
  watch(page);
  context.on('page', watch);
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname === 'api.spaceflightnewsapi.net') providerRequests.push(request);
    else if (url.hostname === 'example.test') articleRequests.push(request.url());
    else if (
      ['http:', 'https:'].includes(url.protocol) &&
      !['127.0.0.1', 'localhost'].includes(url.hostname)
    ) {
      unexpectedRequests.push(request.url());
    }
  });
  await context.route('https://api.spaceflightnewsapi.net/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(RECOMMENDATION_FIXTURE_PAYLOAD),
    }),
  );
  await context.route('https://example.test/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>TEST FIXTURE article</title><link rel="icon" href="data:,"><p>Fictional test destination.</p>',
    }),
  );
  await page.clock.install({ time: new Date('2026-12-12T09:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.afterEach(() => {
  expect(browserErrors, 'Неожиданные ошибки браузера').toEqual([]);
  expect(unexpectedRequests, 'Рекомендации выполняются локально').toEqual([]);
  expect(articleRequests).toHaveLength(expectedArticleRequests);
  for (const url of articleRequests) expect(url).toBe(TECHNOLOGY.url);
  for (const request of providerRequests) {
    expect(request.url(), 'Интересы и действия не отправляются поставщику').toBe(ENDPOINT);
    expect(request.method()).toBe('GET');
    expect(request.postData()).toBeNull();
    expect(request.headers().cookie).toBeUndefined();
    expect(request.headers().referer).toBeUndefined();
  }
});

function article(page: Page, title: string) {
  return page.getByRole('article', { name: title, exact: true });
}
function source(page: Page) {
  return page.getByRole('region', { name: 'Источник новостей', exact: true });
}
function firstArticle(page: Page) {
  return page.getByRole('article').first().getByRole('heading', { level: 2 });
}
function numeric(text: string) {
  return Number(
    text
      .replace(/[\s\u00a0\u202f]/g, '')
      .replace(',', '.')
      .replace('−', '-'),
  );
}
async function openNews(page: Page) {
  await page.goto('/#/news');
  await expect(page.getByRole('heading', { name: 'Новости', exact: true })).toBeVisible();
}
async function connect(page: Page) {
  await openNews(page);
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(8);
  await expect(
    source(page).getByRole('button', { name: 'Отключить источник', exact: true }),
  ).toBeEnabled();
}
async function openPreferences(page: Page) {
  await page.goto('/#/news/preferences');
  await expect(
    page.getByRole('heading', { name: 'Параметры рекомендаций', exact: true }),
  ).toBeVisible();
}
async function expectWeight(
  page: Page,
  category: string,
  column: 'B' | 'R' | 'L' | 'W' | 'N',
  value: number,
) {
  const table = page.getByRole('table', { name: 'Параметры тем', exact: true });
  const row = table.getByRole('row').filter({ hasText: new RegExp(`^${category}`) });
  const index = { B: 1, R: 2, L: 3, W: 4, N: 5 }[column];
  const cell = row.locator('th,td').nth(index);
  await expect.poll(async () => numeric(await cell.innerText())).toBe(value);
}
async function explanation(page: Page, title: string) {
  const details = article(page, title).locator('details.news-explanation');
  await expect(details).toBeVisible();
  if ((await details.getAttribute('open')) === null) {
    await details.getByText('Почему эта публикация', { exact: true }).click();
  }
  return details;
}
function factor(details: Locator, label: string) {
  return details
    .locator('dt')
    .filter({ hasText: new RegExp(`^${label}$`) })
    .locator('..')
    .locator('dd');
}
async function saveInterests(page: Page, selected: Array<'Наука' | 'Технологии'>, name?: string) {
  await page.goto('/#/profile');
  if (name) await page.getByLabel('Как к вам обращаться?', { exact: true }).fill(name);
  for (const label of ['Наука', 'Технологии'] as const) {
    const button = page.getByRole('button', { name: label, exact: true });
    const desired = selected.includes(label);
    if ((await button.getAttribute('aria-pressed')) !== String(desired)) await button.click();
    await expect(button).toHaveAttribute('aria-pressed', String(desired));
  }
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
}
async function openOriginal(page: Page) {
  const popupPromise = page.waitForEvent('popup');
  await article(page, TECHNOLOGY.title)
    .getByRole('link', { name: `Читать в источнике: ${TECHNOLOGY.title}`, exact: true })
    .click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');
  await popup.close();
}

test('изменение интересов пересчитывает порядок и объяснение, выбор сохраняется после reload', async ({
  page,
}) => {
  await connect(page);
  await expect(firstArticle(page)).toHaveText(NEUTRAL.title);
  await expect(page.getByRole('article').nth(4)).toContainText('Новая тема: ещё нет ваших оценок');
  const fresh = await explanation(page, NEUTRAL.title);
  const older = await explanation(page, OLDER.title);
  expect(numeric(await factor(fresh, 'Свежесть').innerText())).toBeGreaterThan(
    numeric(await factor(older, 'Свежесть').innerText()),
  );
  await saveInterests(page, ['Технологии'], 'Тест интересов');
  await openNews(page);
  await expect(firstArticle(page)).toHaveText(TECHNOLOGY.title);
  await expect(article(page, TECHNOLOGY.title).locator('.news-article__reason')).toContainText(
    'Технологии',
  );
  await saveInterests(page, ['Наука']);
  await openNews(page);
  await expect(firstArticle(page)).toHaveText(SCIENCE.title);
  await expect(article(page, SCIENCE.title).locator('.news-article__reason')).toContainText(
    'Наука',
  );
  await page.reload();
  await expect(firstArticle(page)).toHaveText(SCIENCE.title);
  await openPreferences(page);
  await expectWeight(page, 'Наука', 'B', 3);
  await expectWeight(page, 'Технологии', 'B', 0);
  expect(providerRequests).toHaveLength(1);
});

test('оценка меняет вес, порядок и разбор рейтинга без накопления от повторных переключений', async ({
  page,
}) => {
  await connect(page);
  await expect(firstArticle(page)).toHaveText(NEUTRAL.title);
  const secondTitle = page.getByRole('article').nth(1).getByRole('heading', { level: 2 });
  const fourthTitle = page.getByRole('article').nth(3).getByRole('heading', { level: 2 });
  await expect(fourthTitle).toHaveText(BUSINESS.title);
  const like = article(page, BUSINESS.title).getByRole('button', {
    name: `Интересно: ${BUSINESS.title}`,
    exact: true,
  });
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  await expect(secondTitle).toHaveText(BUSINESS.title);
  await expect(article(page, BUSINESS.title).locator('.news-article__reason')).toContainText(
    'Бизнес',
  );
  const details = await explanation(page, BUSINESS.title);
  await expect(details.getByRole('table', { name: 'Вклад категорий', exact: true })).toBeVisible();
  await expect
    .poll(async () => numeric(await factor(details, 'Сигнал этой статьи').innerText()))
    .toBe(3);
  await expect.poll(async () => numeric(await factor(details, 'Вклад тем').innerText())).toBe(9);
  const likedScore = numeric(await factor(details, 'Итоговый рейтинг').innerText());
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await expect(like).toBeEnabled();
  await expect(firstArticle(page)).toHaveText(NEUTRAL.title);
  await expect(fourthTitle).toHaveText(BUSINESS.title);
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  await expect(secondTitle).toHaveText(BUSINESS.title);
  await page.reload();
  await expect(secondTitle).toHaveText(BUSINESS.title);
  const reloaded = await explanation(page, BUSINESS.title);
  await expect
    .poll(async () => numeric(await factor(reloaded, 'Итоговый рейтинг').innerText()))
    .toBe(likedScore);
  await article(page, BUSINESS.title)
    .getByRole('link', { name: 'Параметры рекомендаций', exact: true })
    .click();
  await expectWeight(page, 'Бизнес и индустрия', 'R', 1.5);
  await expectWeight(page, 'Космос', 'R', 1.5);
  await expectWeight(page, 'Бизнес и индустрия', 'N', 1);
  expect(providerRequests).toHaveLength(1);
});

test('повторное открытие оригинала даёт один просмотр и один сигнал темы', async ({ page }) => {
  await connect(page);
  expectedArticleRequests = 2;
  await openOriginal(page);
  let details = await explanation(page, TECHNOLOGY.title);
  await expect
    .poll(async () => numeric(await factor(details, 'Штраф за просмотр').innerText()))
    .toBe(-6);
  await expect
    .poll(async () => numeric(await factor(details, 'Сигнал этой статьи').innerText()))
    .toBe(1);
  const viewedScore = numeric(await factor(details, 'Итоговый рейтинг').innerText());
  await openOriginal(page);
  details = await explanation(page, TECHNOLOGY.title);
  await expect
    .poll(async () => numeric(await factor(details, 'Итоговый рейтинг').innerText()))
    .toBe(viewedScore);
  await openPreferences(page);
  await expectWeight(page, 'Технологии', 'R', 0.5);
  await expectWeight(page, 'Космос', 'R', 0.5);
  await expectWeight(page, 'Технологии', 'N', 1);
  await page.reload();
  await expectWeight(page, 'Технологии', 'R', 0.5);
  expect(providerRequests).toHaveLength(1);
});

test('сброс можно отменить, подтверждение сохраняет профиль и избранное без прежнего сигнала +4', async ({
  page,
}) => {
  await saveInterests(page, ['Наука'], 'Тест сброса адаптации');
  await connect(page);
  await article(page, SCIENCE.title)
    .getByRole('button', { name: `В избранное: ${SCIENCE.title}`, exact: true })
    .click();
  await expect(
    article(page, SCIENCE.title).getByRole('button', {
      name: `Убрать из избранного: ${SCIENCE.title}`,
      exact: true,
    }),
  ).toBeEnabled();
  await article(page, TECHNOLOGY.title)
    .getByRole('button', { name: `Интересно: ${TECHNOLOGY.title}`, exact: true })
    .click();
  await expect(
    article(page, TECHNOLOGY.title).getByRole('button', {
      name: `Интересно: ${TECHNOLOGY.title}`,
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'true');
  await openPreferences(page);
  await expectWeight(page, 'Наука', 'R', 2);
  await page.getByRole('button', { name: 'Сбросить адаптацию', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Сбросить адаптацию', exact: true });
  await expect(dialog).toContainText('Выбранные в профиле интересы и сохранённые статьи останутся');
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expectWeight(page, 'Наука', 'R', 2);
  await page.getByRole('button', { name: 'Сбросить адаптацию', exact: true }).click();
  await dialog.getByRole('button', { name: 'Сбросить накопленные данные', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByText('Адаптация сброшена. Интересы и избранное сохранены.', { exact: true }),
  ).toBeVisible();
  await expectWeight(page, 'Наука', 'B', 3);
  for (const category of ['Наука', 'Технологии', 'Космос'])
    await expectWeight(page, category, 'R', 0);
  await expect(
    page
      .getByRole('region', { name: 'Оценки публикаций', exact: true })
      .getByRole('button', { name: /^Отменить оценку:/ }),
  ).toHaveCount(0);
  await openNews(page);
  await page.getByRole('tab', { name: 'Избранное', exact: true }).click();
  await expect(article(page, SCIENCE.title)).toBeVisible();
  await expect(
    article(page, SCIENCE.title).getByRole('button', {
      name: `Убрать из избранного: ${SCIENCE.title}`,
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'true');
  const savedDetails = await explanation(page, SCIENCE.title);
  await expect
    .poll(async () => numeric(await factor(savedDetails, 'Сигнал этой статьи').innerText()))
    .toBe(0);
  await page.reload();
  await openPreferences(page);
  await expectWeight(page, 'Наука', 'R', 0);
  await expectWeight(page, 'Космос', 'R', 0);
  await page.goto('/#/profile');
  await expect(page.getByLabel('Как к вам обращаться?', { exact: true })).toHaveValue(
    'Тест сброса адаптации',
  );
  await expect(page.getByRole('button', { name: 'Наука', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(providerRequests).toHaveLength(1);
});

test('оценку можно отменить по сохранённой истории после очистки кеша и отключения источника', async ({
  page,
}) => {
  await connect(page);
  await article(page, BUSINESS.title)
    .getByRole('button', { name: `Не интересно: ${BUSINESS.title}`, exact: true })
    .click();
  await expect(article(page, BUSINESS.title)).toHaveCount(0);
  await source(page).getByRole('button', { name: 'Очистить кеш новостей', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await source(page).getByRole('button', { name: 'Отключить источник', exact: true }).click();
  await expect(
    source(page).getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  await openPreferences(page);
  await expectWeight(page, 'Бизнес и индустрия', 'R', -2);
  const ratings = page.getByRole('region', { name: 'Оценки публикаций', exact: true });
  const undo = ratings.getByRole('button', {
    name: `Отменить оценку: snapi:${BUSINESS.id}`,
    exact: true,
  });
  await expect(undo).toBeEnabled();
  await expect(ratings).toContainText(BUSINESS.url);
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expectWeight(page, 'Бизнес и индустрия', 'R', 0);
  await expectWeight(page, 'Космос', 'R', 0);
  await page.reload();
  await expectWeight(page, 'Бизнес и индустрия', 'R', 0);
  await expect(undo).toHaveCount(0);
  expect(providerRequests).toHaveLength(1);
  await connect(page);
  await expect(article(page, BUSINESS.title)).toBeVisible();
  await expect(
    article(page, BUSINESS.title).getByRole('button', {
      name: `Не интересно: ${BUSINESS.title}`,
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'false');
  expect(providerRequests).toHaveLength(2);
});

test('разбор рейтинга, параметры и подтверждение сброса доступны на 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  await connect(page);
  const noOverflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await noOverflow()).toBe(true);
  const details = await explanation(page, SCIENCE.title);
  await expect(details.getByRole('table', { name: 'Вклад категорий', exact: true })).toBeVisible();
  expect(await noOverflow()).toBe(true);
  await openPreferences(page);
  await expectWeight(page, 'Наука', 'W', 0);
  expect(await noOverflow()).toBe(true);
  await page.getByRole('button', { name: 'Сбросить адаптацию', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Сбросить адаптацию', exact: true });
  await expect(dialog).toBeVisible();
  expect(await noOverflow()).toBe(true);
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(dialog).not.toBeVisible();
});
