import { expect, test, type Page, type Request } from '@playwright/test';
import { NEWS_FIXTURE_PAYLOAD, NEWS_FIXTURE_TITLES } from '../src/test/fixtures/news';

const ENDPOINT = 'https://api.spaceflightnewsapi.net/v4/articles/?limit=100&ordering=-published_at';
const [RESEARCH, TECHNOLOGY, DIARY] = NEWS_FIXTURE_TITLES;
const browserErrors: string[] = [];
const unexpectedRequests: string[] = [];
const providerRequests: Request[] = [];
let providerPayload: unknown;

test.beforeEach(async ({ page, context }) => {
  browserErrors.length = 0;
  unexpectedRequests.length = 0;
  providerRequests.length = 0;
  providerPayload = structuredClone(NEWS_FIXTURE_PAYLOAD);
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
    else if (
      ['http:', 'https:'].includes(url.protocol) &&
      !['127.0.0.1', 'localhost'].includes(url.hostname)
    ) {
      unexpectedRequests.push(request.url());
    }
  });
  // All provider responses in this file are clearly fictional fixtures, never live news.
  await context.route('https://api.spaceflightnewsapi.net/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(providerPayload),
    }),
  );
  await page.clock.install({ time: new Date('2026-12-12T09:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.afterEach(() => {
  expect(browserErrors, 'Неожиданные ошибки браузера').toEqual([]);
  expect(unexpectedRequests, 'Нет внешних изображений и посторонних запросов').toEqual([]);
  for (const request of providerRequests) {
    expect(request.url(), 'Персональные параметры не попадают в URL').toBe(ENDPOINT);
    expect(request.method()).toBe('GET');
    expect(request.postData()).toBeNull();
    expect(request.headers().cookie).toBeUndefined();
    expect(request.headers().referer).toBeUndefined();
    expect(request.headers().authorization).toBeUndefined();
  }
});

function source(page: Page) {
  return page.getByRole('region', { name: 'Источник новостей', exact: true });
}
function article(page: Page, title: string) {
  return page.getByRole('article', { name: title, exact: true });
}
function tab(page: Page, name: string) {
  return page.getByRole('tab', { name, exact: true });
}
async function openNews(page: Page) {
  await page.goto('/#/news');
  await expect(page.getByRole('heading', { name: 'Новости', exact: true })).toBeVisible();
  await expect(source(page)).toBeVisible();
}
async function connect(page: Page) {
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(article(page, RESEARCH)).toBeVisible();
  await expect(
    source(page).getByRole('button', { name: 'Отключить источник', exact: true }),
  ).toBeEnabled();
}

test('новости загружаются только после подключения, дубли не создают карточки', async ({
  page,
}) => {
  providerPayload = {
    ...NEWS_FIXTURE_PAYLOAD,
    results: [
      ...NEWS_FIXTURE_PAYLOAD.results,
      {
        ...NEWS_FIXTURE_PAYLOAD.results[0],
        id: 199,
        title: '[TEST FIXTURE] Duplicate research URL',
        url: 'https://EXAMPLE.test/research?edition=1&utm_campaign=duplicate#other',
      },
    ],
  };
  await page.goto('/');
  await expect(
    source(page).getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  expect(providerRequests).toHaveLength(0);
  await openNews(page);
  await page.getByLabel('Поиск по новостям', { exact: true }).fill('Локальный личный запрос');
  expect(providerRequests).toHaveLength(0);
  await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
  await connect(page);
  expect(providerRequests).toHaveLength(1);
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(article(page, '[TEST FIXTURE] Duplicate research URL')).toHaveCount(0);
  await expect(source(page)).toContainText('Источник ленты: Spaceflight News API (SNAPI)');
  const research = article(page, RESEARCH);
  await expect(research).toContainText('Test Observatory');
  await expect(research).toContainText(NEWS_FIXTURE_PAYLOAD.results[0].summary);
  await expect(research.getByLabel(/^Опубликовано:/)).toHaveAttribute(
    'datetime',
    '2026-12-12T08:00:00.000Z',
  );
  const categories = research.getByRole('list', { name: 'Категории публикации', exact: true });
  await expect(categories.getByRole('listitem')).toHaveText(['Космос', 'Наука']);
  const original = research.getByRole('link', {
    name: `Читать в источнике: ${RESEARCH}`,
    exact: true,
  });
  await expect(original).toHaveAttribute('href', NEWS_FIXTURE_PAYLOAD.results[0].url);
  await expect(original).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(article(page, DIARY).getByText('Дата не указана', { exact: true })).toBeVisible();
});

test('поиск и категории работают локально и не дублируют многотематические публикации', async ({
  page,
}) => {
  await openNews(page);
  await connect(page);
  await page.getByLabel('Поиск по новостям', { exact: true }).fill('Test Industry');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(article(page, TECHNOLOGY)).toBeVisible();
  await page.getByLabel('Категория новостей', { exact: true }).selectOption({ label: 'Наука' });
  await expect(page.getByRole('article')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'По этим условиям ничего не найдено', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await page
    .getByLabel('Категория новостей', { exact: true })
    .selectOption({ label: 'Бизнес и индустрия' });
  await expect(page.getByRole('article')).toHaveCount(1);
  const categories = article(page, TECHNOLOGY).getByRole('list', {
    name: 'Категории публикации',
    exact: true,
  });
  await expect(categories.getByRole('listitem')).toHaveText([
    'Космос',
    'Технологии',
    'Бизнес и индустрия',
  ]);
  await page.getByLabel('Категория новостей', { exact: true }).selectOption({ label: 'Космос' });
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(providerRequests).toHaveLength(1);
});

test('оценки и избранное сохраняются, скрытую публикацию можно вернуть', async ({ page }) => {
  await openNews(page);
  await connect(page);
  const like = article(page, RESEARCH).getByRole('button', {
    name: `Интересно: ${RESEARCH}`,
    exact: true,
  });
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'false');
  await expect(like).toBeEnabled();
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toBeEnabled();
  await article(page, RESEARCH)
    .getByRole('button', { name: `В избранное: ${RESEARCH}`, exact: true })
    .click();
  await expect(
    article(page, RESEARCH).getByRole('button', {
      name: `Убрать из избранного: ${RESEARCH}`,
      exact: true,
    }),
  ).toBeEnabled();
  await article(page, TECHNOLOGY)
    .getByRole('button', { name: `Не интересно: ${TECHNOLOGY}`, exact: true })
    .click();
  await expect(article(page, TECHNOLOGY)).toHaveCount(0);
  await tab(page, 'Скрытые').click();
  const dislike = article(page, TECHNOLOGY).getByRole('button', {
    name: `Не интересно: ${TECHNOLOGY}`,
    exact: true,
  });
  await expect(dislike).toHaveAttribute('aria-pressed', 'true');
  await expect(dislike).toBeEnabled();
  await page.reload();
  await expect(article(page, RESEARCH)).toBeVisible();
  await expect(article(page, TECHNOLOGY)).toHaveCount(0);
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Избранное').click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(article(page, RESEARCH)).toBeVisible();
  await tab(page, 'Скрытые').click();
  await expect(dislike).toHaveAttribute('aria-pressed', 'true');
  await dislike.click();
  await expect(article(page, TECHNOLOGY)).toHaveCount(0);
  await tab(page, 'Лента').click();
  await expect(article(page, TECHNOLOGY)).toBeVisible();
  await expect(
    article(page, TECHNOLOGY).getByRole('button', {
      name: `Не интересно: ${TECHNOLOGY}`,
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(providerRequests).toHaveLength(1);
});

test('свежий кеш не запрашивается повторно, неудачное обновление сохраняет копию и допускает повтор', async ({
  page,
}) => {
  await openNews(page);
  await connect(page);
  await page.reload();
  await expect(article(page, RESEARCH)).toBeVisible();
  await expect(source(page)).toContainText('Сохранённая копия');
  expect(providerRequests).toHaveLength(1);
  providerPayload = { results: [{ title: '[TEST FIXTURE] Invalid incomplete response' }] };
  await page.clock.fastForward(31 * 60_000);
  await expect(source(page).getByRole('alert')).toContainText(
    'Источник вернул некорректные данные новостей',
  );
  await expect(source(page)).toContainText(
    'Не удалось обновить новости. Показана сохранённая копия.',
  );
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(providerRequests).toHaveLength(2);
  providerPayload = NEWS_FIXTURE_PAYLOAD;
  await source(page).getByRole('button', { name: 'Повторить загрузку', exact: true }).click();
  await expect(source(page).getByRole('alert')).toHaveCount(0);
  await expect(source(page)).toContainText('Получено');
  await expect(page.getByRole('article')).toHaveCount(3);
  expect(providerRequests).toHaveLength(3);
});

test('некорректный ответ показывает ошибку без вымышленных новостей, повтор восстанавливает ленту', async ({
  page,
}) => {
  providerPayload = { unexpected: 'fictional invalid response for test' };
  await openNews(page);
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(source(page).getByRole('alert')).toContainText(
    'Источник вернул некорректные данные новостей',
  );
  await expect(
    page.getByRole('heading', { name: 'Публикации пока недоступны', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(0);
  providerPayload = NEWS_FIXTURE_PAYLOAD;
  await source(page).getByRole('button', { name: 'Повторить загрузку', exact: true }).click();
  await expect(article(page, RESEARCH)).toBeVisible();
  await expect(source(page).getByRole('alert')).toHaveCount(0);
  expect(providerRequests).toHaveLength(2);
});

test('пустой корректный ответ отличается от ошибки источника', async ({ page }) => {
  providerPayload = { results: [] };
  await openNews(page);
  await source(page).getByRole('button', { name: 'Подключить новости', exact: true }).click();
  await expect(
    source(page).getByRole('button', { name: 'Отключить источник', exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole('heading', { name: 'В источнике пока нет доступных публикаций', exact: true }),
  ).toBeVisible();
  await expect(source(page).getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('article')).toHaveCount(0);
  expect(providerRequests).toHaveLength(1);
});

test('очистка кеша и отключение источника сохраняют избранное и профиль', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?', { exact: true }).fill('Тест новостного кеша');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await openNews(page);
  await connect(page);
  await article(page, RESEARCH)
    .getByRole('button', { name: `В избранное: ${RESEARCH}`, exact: true })
    .click();
  await expect(
    article(page, RESEARCH).getByRole('button', {
      name: `Убрать из избранного: ${RESEARCH}`,
      exact: true,
    }),
  ).toBeEnabled();
  await source(page).getByRole('button', { name: 'Очистить кеш новостей', exact: true }).click();
  await expect(page.getByRole('article')).toHaveCount(0);
  await source(page).getByRole('button', { name: 'Отключить источник', exact: true }).click();
  await expect(
    source(page).getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  await tab(page, 'Избранное').click();
  await expect(article(page, RESEARCH)).toBeVisible();
  await page.reload();
  await expect(
    source(page).getByRole('button', { name: 'Подключить новости', exact: true }),
  ).toBeEnabled();
  await tab(page, 'Избранное').click();
  await expect(article(page, RESEARCH)).toBeVisible();
  expect(providerRequests).toHaveLength(1);
  await page.goto('/#/profile');
  await expect(page.getByLabel('Как к вам обращаться?', { exact: true })).toHaveValue(
    'Тест новостного кеша',
  );
});

for (const width of [360, 1440]) {
  test(`новости доступны без горизонтального скролла: ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openNews(page);
    await connect(page);
    const noOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await noOverflow()).toBe(true);
    await page
      .getByLabel('Поиск по новостям', { exact: true })
      .fill('No matching fictional fixture');
    await expect(
      page.getByRole('heading', { name: 'По этим условиям ничего не найдено', exact: true }),
    ).toBeVisible();
    expect(await noOverflow()).toBe(true);
    await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
    await expect(article(page, RESEARCH)).toBeVisible();
    await article(page, RESEARCH)
      .getByRole('button', { name: `В избранное: ${RESEARCH}`, exact: true })
      .click();
    await expect(
      article(page, RESEARCH).getByRole('button', {
        name: `Убрать из избранного: ${RESEARCH}`,
        exact: true,
      }),
    ).toBeEnabled();
    await tab(page, 'Избранное').click();
    await expect(article(page, RESEARCH)).toBeVisible();
    expect(await noOverflow()).toBe(true);
  });
}
