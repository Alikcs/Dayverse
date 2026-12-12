import { expect, test, type Page } from '@playwright/test';

const TODAY = '2026-12-12';
const YESTERDAY = '2026-12-11';
const browserErrors: string[] = [];
const externalRequests: string[] = [];

test.beforeEach(async ({ page, context }) => {
  browserErrors.length = 0;
  externalRequests.length = 0;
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
    if (
      ['http:', 'https:'].includes(url.protocol) &&
      !['127.0.0.1', 'localhost'].includes(url.hostname)
    )
      externalRequests.push(request.url());
  });
  await page.clock.install({ time: new Date('2026-12-12T09:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.afterEach(() => {
  expect(browserErrors, 'Неожиданные ошибки браузера').toEqual([]);
  expect(externalRequests, 'Ежедневные ритуалы работают без сторонних запросов').toEqual([]);
});

function card(page: Page, name: string) {
  return page.getByRole('region', { name, exact: true });
}

function ritualSection(page: Page) {
  return card(page, 'Ежедневные ритуалы');
}

async function ready(page: Page, includeQuote = true) {
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toBeVisible();
  await expect(ritualSection(page)).toHaveAttribute('aria-busy', 'false');
  await expect(card(page, 'Карта Таро')).toBeVisible();
  await expect(card(page, 'Кубик')).toBeVisible();
  await expect(
    card(page, 'Кубик').getByRole('button', { name: /^(Бросить кубик|Бросить ещё)$/ }),
  ).toBeEnabled();
  if (includeQuote) {
    const quote = card(page, 'Установка дня').locator('blockquote');
    await expect(quote).toBeVisible();
    await expect(quote).not.toHaveText('Подбираем настроение дня…');
  }
}

async function openDaily(page: Page) {
  await page.goto('/#/daily');
  await expect(page.getByRole('heading', { name: 'Ритуалы дня', exact: true })).toBeVisible();
  await ready(page);
}

async function selectDate(page: Page, date: string) {
  const input = page.getByLabel('Выбранная дата', { exact: true });
  await input.fill(date);
  await expect(input).toHaveValue(date);
  await ready(page);
}

async function expectUnopened(page: Page) {
  // Wait for persisted daily content first: a loading screen must not satisfy absence checks.
  await ready(page);
  const tarot = card(page, 'Карта Таро');
  const dice = card(page, 'Кубик');
  await expect(tarot.getByText('Ваша карта пока не выбрана', { exact: true })).toBeVisible();
  await expect(tarot.getByRole('button', { name: 'Выбрать карту', exact: true })).toBeEnabled();
  await expect(tarot.getByRole('heading', { level: 3 })).toHaveCount(0);
  await expect(dice.getByText('Кубик ещё не брошен', { exact: true })).toBeVisible();
  await expect(dice.getByRole('button', { name: 'Бросить кубик', exact: true })).toBeEnabled();
  await expect(dice.getByLabel('Результат броска', { exact: true })).toHaveCount(0);
}

async function saveBirthDate(page: Page, date: string) {
  await page.goto('/#/profile');
  await expect(page.getByLabel('Дата рождения', { exact: true })).toBeVisible();
  await page.getByLabel('Дата рождения', { exact: true }).fill(date);
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
}

async function selectSign(page: Page, label: string) {
  const select = card(page, 'Гороскоп').getByLabel('Знак зодиака', { exact: true });
  await expect(select).toBeEnabled();
  const option = select.getByRole('option', { name: new RegExp(`(?:^|\\s)${label}$`) });
  await select.selectOption({ label: (await option.innerText()).trim() });
  await expect(select.locator('option:checked')).toContainText(label);
  await expect(card(page, 'Гороскоп').locator('.daily-horoscope__text')).toBeVisible();
  await expect(select).toBeEnabled();
}

test('карта и кубик остаются закрытыми до действия, включая перезагрузку', async ({ page }) => {
  await openDaily(page);
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(TODAY);
  await expectUnopened(page);
  await expect(
    ritualSection(page).getByText(/Установки, гороскоп и Таро — развлекательный контент/),
  ).toBeVisible();
  await expect(card(page, 'Карта Таро')).toContainText('Одна карта на выбранную дату');
  await expect(card(page, 'Кубик')).toContainText('Числа могут повторяться');

  await page.reload();
  await expectUnopened(page);
  await selectDate(page, YESTERDAY);
  await expectUnopened(page);
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expectUnopened(page);
});

test('установка сохраняется для даты и совпадает с установкой на главной', async ({ page }) => {
  await openDaily(page);
  const quote = card(page, 'Установка дня').locator('blockquote');
  const todayQuote = (await quote.innerText()).trim();
  expect(todayQuote.length).toBeGreaterThan(10);
  await page.reload();
  await ready(page);
  await expect(quote).toHaveText(todayQuote);

  await selectDate(page, YESTERDAY);
  const yesterdayQuote = (await quote.innerText()).trim();
  await page.reload();
  await ready(page);
  await expect(quote).toHaveText(yesterdayQuote);

  await page.goto('/');
  await ready(page, false);
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(
    card(page, 'Выбранный день').getByText(yesterdayQuote, { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(TODAY);
  await expect(card(page, 'Сегодня').getByText(todayQuote, { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Все ритуалы', exact: true }).click();
  await ready(page);
  await expect(quote).toHaveText(todayQuote);
});

test('одна карта Таро сохраняется для каждого выбранного дня', async ({ page }) => {
  await openDaily(page);
  const tarot = card(page, 'Карта Таро');
  await tarot.getByRole('button', { name: 'Выбрать карту', exact: true }).click();
  const result = tarot.getByRole('heading', { level: 3 });
  await expect(result).toBeVisible();
  const todayCard = (await result.innerText()).trim();
  const todayMeaning = (await tarot.locator('.daily-tarot__meaning').innerText()).trim();
  expect(todayCard.length).toBeGreaterThan(0);
  expect(todayMeaning.length).toBeGreaterThan(10);
  await expect(tarot.getByText('Карта этого дня сохранена', { exact: true })).toBeVisible();
  await expect(tarot.getByRole('button', { name: 'Выбрать карту', exact: true })).toHaveCount(0);

  await page.reload();
  await ready(page);
  await expect(result).toHaveText(todayCard);
  await expect(tarot.locator('.daily-tarot__meaning')).toHaveText(todayMeaning);
  await selectDate(page, YESTERDAY);
  await expectUnopened(page);
  await tarot.getByRole('button', { name: 'Выбрать карту', exact: true }).click();
  await expect(result).toBeVisible();
  const yesterdayCard = (await result.innerText()).trim();
  await selectDate(page, TODAY);
  await expect(result).toHaveText(todayCard);
  await selectDate(page, YESTERDAY);
  await expect(result).toHaveText(yesterdayCard);
  await page.reload();
  await ready(page);
  await expect(result).toHaveText(yesterdayCard);
  await expect(tarot.getByRole('button', { name: 'Выбрать карту', exact: true })).toHaveCount(0);
});

test('кубик сохраняет последний результат и число бросков отдельно для каждой даты', async ({
  page,
}) => {
  await openDaily(page);
  const dice = card(page, 'Кубик');
  const result = dice.getByLabel('Результат броска', { exact: true });
  await dice.getByRole('button', { name: 'Бросить кубик', exact: true }).click();
  await expect(result).toHaveText(/^[1-6]$/);
  await expect(dice.getByText('Бросков за день: 1', { exact: true })).toBeVisible();
  const rollAgain = dice.getByRole('button', { name: 'Бросить ещё', exact: true });
  await expect(rollAgain).toBeEnabled();
  await rollAgain.click();
  await expect(dice.getByText('Бросков за день: 2', { exact: true })).toBeVisible();
  await expect(result).toHaveText(/^[1-6]$/);
  await expect(rollAgain).toBeEnabled();
  // Repeated numbers are legitimate; the count proves a second user action was saved.
  const todayRoll = (await result.innerText()).trim();
  await page.reload();
  await ready(page);
  await expect(result).toHaveText(todayRoll);
  await expect(dice.getByText('Бросков за день: 2', { exact: true })).toBeVisible();

  await selectDate(page, YESTERDAY);
  await expectUnopened(page);
  await dice.getByRole('button', { name: 'Бросить кубик', exact: true }).click();
  await expect(result).toHaveText(/^[1-6]$/);
  await expect(dice.getByText('Бросков за день: 1', { exact: true })).toBeVisible();
  const yesterdayRoll = (await result.innerText()).trim();
  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(TODAY);
  await expect(result).toHaveText(todayRoll);
  await expect(dice.getByText('Бросков за день: 2', { exact: true })).toBeVisible();
  await selectDate(page, YESTERDAY);
  await expect(result).toHaveText(yesterdayRoll);
  await page.reload();
  await ready(page);
  await expect(result).toHaveText(yesterdayRoll);
  await expect(dice.getByText('Бросков за день: 1', { exact: true })).toBeVisible();
});

test('ошибка квоты при новом броске сохраняет прежний результат и счётчик', async ({ page }) => {
  await openDaily(page);
  const dice = card(page, 'Кубик');
  const result = dice.getByLabel('Результат броска', { exact: true });
  await dice.getByRole('button', { name: 'Бросить кубик', exact: true }).click();
  await expect(result).toHaveText(/^[1-6]$/);
  await expect(dice.getByText('Бросков за день: 1', { exact: true })).toBeVisible();
  const rollAgain = dice.getByRole('button', { name: 'Бросить ещё', exact: true });
  await expect(rollAgain).toBeEnabled();
  const savedRoll = (await result.innerText()).trim();

  // Simulate the browser rejecting writes after a real, committed result exists.
  await page.evaluate(() => {
    Storage.prototype.setItem = function () {
      throw new DOMException('Injected quota failure', 'QuotaExceededError');
    };
  });
  await rollAgain.click();
  await expect(dice.getByRole('alert')).toContainText('Недостаточно места в браузере');
  await expect(rollAgain).toBeEnabled();
  await expect(result).toHaveText(savedRoll);
  await expect(dice.getByText('Бросков за день: 1', { exact: true })).toBeVisible();
  await expect(dice.getByText('Бросков за день: 2', { exact: true })).toHaveCount(0);

  // Reload also restores the native Storage method; the failed attempt must stay uncommitted.
  await page.reload();
  await ready(page);
  await expect(result).toHaveText(savedRoll);
  await expect(dice.getByText('Бросков за день: 1', { exact: true })).toBeVisible();
  await expect(dice.getByRole('alert')).toHaveCount(0);
  await rollAgain.click();
  await expect(dice.getByText('Бросков за день: 2', { exact: true })).toBeVisible();
  await expect(result).toHaveText(/^[1-6]$/);
});

test('гороскоп доступен без профиля и хранится для даты и выбранного знака', async ({ page }) => {
  await openDaily(page);
  const horoscope = card(page, 'Гороскоп');
  const sign = horoscope.getByLabel('Знак зодиака', { exact: true });
  const text = horoscope.locator('.daily-horoscope__text');
  await expect(sign).toHaveValue('');
  await expect(
    horoscope.getByText('Выберите свой знак, чтобы прочитать настроение выбранного дня.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(text).toHaveCount(0);
  await expect(horoscope).toContainText('заполнять профиль не обязательно');
  await selectSign(page, 'Овен');
  await expect(text).toBeVisible();
  const ariesToday = (await text.innerText()).trim();
  expect(ariesToday.length).toBeGreaterThan(10);
  await expect(sign).toBeEnabled();
  await page.reload();
  await ready(page);
  await expect(sign.locator('option:checked')).toContainText('Овен');
  await expect(text).toHaveText(ariesToday);

  await selectDate(page, YESTERDAY);
  await selectSign(page, 'Овен');
  await expect(text).toBeVisible();
  const ariesYesterday = (await text.innerText()).trim();
  await selectSign(page, 'Рак');
  const cancerYesterday = (await text.innerText()).trim();
  await expect(sign).toBeEnabled();
  await selectSign(page, 'Овен');
  await expect(text).toHaveText(ariesYesterday);
  await selectSign(page, 'Рак');
  await expect(text).toHaveText(cancerYesterday);
  await page.reload();
  await ready(page);
  await expect(sign.locator('option:checked')).toContainText('Рак');
  await expect(text).toHaveText(cancerYesterday);
  await selectDate(page, TODAY);
  await expect(sign.locator('option:checked')).toContainText('Овен');
  await expect(text).toHaveText(ariesToday);

  await page.goto('/#/profile');
  await expect(page.getByLabel('Дата рождения', { exact: true })).toHaveValue('');
  await expect(page.getByLabel('Как к вам обращаться?', { exact: true })).toHaveValue('');
});

test('гороскоп учитывает дату рождения и возвращается к ручному выбору после её удаления', async ({
  page,
}) => {
  await openDaily(page);
  await selectSign(page, 'Рак');
  await expect(card(page, 'Гороскоп').locator('.daily-horoscope__text')).toBeVisible();
  await saveBirthDate(page, '1995-05-21');
  await openDaily(page);
  const horoscope = card(page, 'Гороскоп');
  const text = horoscope.locator('.daily-horoscope__text');
  await expect(horoscope.getByText('Знак из профиля: Близнецы', { exact: true })).toBeVisible();
  await expect(horoscope.getByLabel('Знак зодиака', { exact: true })).toHaveCount(0);
  await expect(text).toBeVisible();
  const gemini = (await text.innerText()).trim();
  await page.reload();
  await ready(page);
  await expect(text).toHaveText(gemini);
  await saveBirthDate(page, '1995-04-15');
  await openDaily(page);
  await expect(horoscope.getByText('Знак из профиля: Овен', { exact: true })).toBeVisible();
  await expect(text).toBeVisible();
  await saveBirthDate(page, '');
  await openDaily(page);
  const sign = horoscope.getByLabel('Знак зодиака', { exact: true });
  await expect(sign).toBeEnabled();
  await selectSign(page, 'Рак');
  await expect(sign.locator('option:checked')).toContainText('Рак');
  await expect(text).toBeVisible();
});

for (const width of [360, 1440]) {
  test(`ритуалы доступны с уменьшением движения без горизонтального скролла: ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await openDaily(page);
    const noOverflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(await noOverflow()).toBe(true);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(
      true,
    );
    await selectSign(page, 'Стрелец');
    await expect(card(page, 'Гороскоп').locator('.daily-horoscope__text')).toBeVisible();
    await card(page, 'Карта Таро')
      .getByRole('button', { name: 'Выбрать карту', exact: true })
      .click();
    await expect(card(page, 'Карта Таро').getByRole('heading', { level: 3 })).toBeVisible();
    await card(page, 'Кубик').getByRole('button', { name: 'Бросить кубик', exact: true }).click();
    await expect(card(page, 'Кубик').getByLabel('Результат броска', { exact: true })).toHaveText(
      /^[1-6]$/,
    );
    expect(await noOverflow()).toBe(true);
    const runningMotion = await ritualSection(page).evaluate((element) =>
      element.getAnimations({ subtree: true }).some((animation) => {
        const timing = animation.effect?.getComputedTiming();
        return animation.playState === 'running' && Number(timing?.duration ?? 0) > 1;
      }),
    );
    expect(runningMotion, 'Результаты доступны без длительной анимации при reduced motion').toBe(
      false,
    );
  });
}
