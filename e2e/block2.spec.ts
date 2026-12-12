import { expect, test, type Page } from '@playwright/test';

const TODAY = '2026-12-12';
const YESTERDAY = '2026-12-11';
const WEEK_START = '2026-12-07';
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
  // Fictional scenario dates; the browser clock, not the application state, is fixed.
  await page.clock.install({ time: new Date('2026-12-12T09:00:00Z') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.afterEach(() => {
  expect(browserErrors, 'Неожиданные ошибки браузера').toEqual([]);
  expect(externalRequests, 'Календарь и привычки работают без сторонних запросов').toEqual([]);
});

async function openPage(page: Page, route: 'calendar' | 'habits') {
  await page.goto(`/#/${route}`);
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: route === 'calendar' ? 'Добавить событие' : 'Добавить привычку',
      exact: true,
    }),
  ).toBeVisible();
}

async function selectDate(page: Page, date: string) {
  const input = page.getByLabel('Выбранная дата', { exact: true });
  await input.fill(date);
  await expect(input).toHaveValue(date);
}

async function createHabit(page: Page, title: string, startDate = WEEK_START) {
  await page.getByRole('button', { name: 'Добавить привычку', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Новая привычка', exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Название привычки', { exact: true }).fill(title);
  await dialog.getByLabel('Дата начала', { exact: true }).fill(startDate);
  await dialog.getByRole('button', { name: 'Сохранить привычку', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('article', { name: title, exact: true })).toBeVisible();
}

function completion(page: Page, title: string) {
  return page.getByRole('checkbox', { name: `Выполнено: ${title}`, exact: true });
}

async function setCompletion(page: Page, title: string, completed: boolean) {
  const checkbox = completion(page, title);
  await expect(checkbox).toBeEnabled();
  if (completed) await expect(checkbox).not.toBeChecked();
  else await expect(checkbox).toBeChecked();
  // Persistence is async: click expresses the user action, then await the committed state.
  await checkbox.click();
  if (completed) await expect(checkbox).toBeChecked();
  else await expect(checkbox).not.toBeChecked();
  await expect(checkbox).toBeEnabled();
}

test('привычка и отметки сохраняются, история относится к выбранному дню', async ({ page }) => {
  const title = 'Тестовая привычка: читать десять минут';
  await openPage(page, 'habits');
  await createHabit(page, title);
  await selectDate(page, YESTERDAY);
  await setCompletion(page, title, true);

  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(completion(page, title)).toBeChecked();
  const historyDay = page
    .getByRole('group', { name: 'История за 7 дней', exact: true })
    .getByRole('button', { name: /^11 декабря 2026/ });
  await expect(historyDay).toHaveAttribute('aria-pressed', 'true');
  await expect(historyDay).toContainText('1/1');

  await selectDate(page, '2026-12-10');
  await expect(completion(page, title)).not.toBeChecked();
  await setCompletion(page, title, true);
  await setCompletion(page, title, false);
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue('2026-12-10');
  await expect(completion(page, title)).not.toBeChecked();
  await selectDate(page, TODAY);
  await expect(completion(page, title)).not.toBeChecked();
  await historyDay.click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(completion(page, title)).toBeChecked();

  await page
    .getByRole('navigation', { name: 'Основная навигация', exact: true })
    .getByRole('link', { name: 'Календарь', exact: true })
    .click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(completion(page, title)).toBeChecked();
  await page.reload();
  await expect(completion(page, title)).toBeChecked();
});

test('статистика недели, месяца и года использует историю без будущих дней', async ({ page }) => {
  const title = 'Тестовая привычка: утренняя зарядка';
  await openPage(page, 'habits');
  // A start before December makes all three reporting periods observably different.
  await createHabit(page, title, '2026-11-30');
  for (const date of ['2026-12-10', YESTERDAY]) {
    await selectDate(page, date);
    await setCompletion(page, title, true);
  }
  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(TODAY);

  const habit = page.getByRole('article', { name: title, exact: true });
  for (const label of ['Текущая серия', 'Лучшая серия']) {
    await expect(
      habit.locator('dt').filter({ hasText: label }).locator('..').locator('dd'),
    ).toHaveText('2');
  }
  const statistics = page.getByRole('region', { name: 'Статистика привычек', exact: true });
  await expect(statistics).toBeVisible();
  const statistic = (label: string) =>
    statistics.locator('dt').filter({ hasText: label }).locator('..').locator('dd');
  const periods = page.getByRole('group', { name: 'Период статистики', exact: true });
  for (const [period, opportunities] of [
    ['Неделя', 6],
    ['Месяц', 12],
    ['Год', 13],
  ] as const) {
    const filter = periods.getByRole('button', { name: period, exact: true });
    await filter.click();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(statistic('Выполнено')).toHaveText('2');
    await expect(statistic('Запланировано')).toHaveText(String(opportunities));
    await expect(statistic('Доля выполнения')).toHaveText(/^\d+(?:[,.]\d+)?\s*%$/);
    const percentage = Number(
      (await statistic('Доля выполнения').innerText()).replace('%', '').replace(',', '.').trim(),
    );
    expect(percentage).toBeCloseTo(200 / opportunities, 0);
  }
});

test('изменение расписания сохраняет прежние отметки, будущие выполнения запрещены', async ({
  page,
}) => {
  const title = 'Тестовая привычка: прогулка';
  await openPage(page, 'habits');
  await createHabit(page, title);
  await selectDate(page, YESTERDAY);
  await setCompletion(page, title, true);
  await selectDate(page, '2026-12-13');
  await expect(completion(page, title)).toBeDisabled();
  await expect(completion(page, title)).not.toBeChecked();

  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await page.getByRole('button', { name: `Редактировать ${title}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Редактировать привычку', exact: true });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel('Периодичность', { exact: true })
    .selectOption({ label: 'По дням недели' });
  for (const weekday of ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Воскресенье']) {
    await dialog.getByRole('checkbox', { name: weekday, exact: true }).uncheck();
  }
  await dialog.getByRole('checkbox', { name: 'Суббота', exact: true }).check();
  await dialog.getByRole('button', { name: 'Сохранить привычку', exact: true }).click();
  await expect(dialog).not.toBeVisible();

  await selectDate(page, YESTERDAY);
  await expect(completion(page, title)).toBeEnabled();
  await expect(completion(page, title)).toBeChecked();
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(completion(page, title)).toBeChecked();
});

test('удаление привычки можно отменить, подтверждённое удаление сохраняется', async ({ page }) => {
  const title = 'Тестовая привычка для удаления';
  await openPage(page, 'habits');
  await createHabit(page, title);
  await setCompletion(page, title, true);

  await page.getByRole('button', { name: `Удалить ${title}`, exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Удалить привычку?', exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(completion(page, title)).toBeChecked();

  await page.getByRole('button', { name: `Удалить ${title}`, exact: true }).click();
  await dialog.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('article', { name: title, exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: title, exact: true })).toHaveCount(0);
});

test('события создаются, редактируются и удаляются в истории выбранного дня', async ({ page }) => {
  const title = 'Тестовое событие: планетарий';
  const renamed = 'Тестовое событие: вечер в планетарии';
  await openPage(page, 'calendar');
  await selectDate(page, YESTERDAY);
  await page.getByRole('button', { name: 'Добавить событие', exact: true }).click();
  const create = page.getByRole('dialog', { name: 'Новое событие', exact: true });
  await create.getByLabel('Название события', { exact: true }).fill(title);
  await create.getByLabel('Дата события', { exact: true }).fill(YESTERDAY);
  await create.getByLabel('Время', { exact: true }).fill('18:30');
  await create
    .getByLabel('Описание', { exact: true })
    .fill('Вымышленная запись для сценария календаря.');
  await create.getByRole('button', { name: 'Сохранить событие', exact: true }).click();
  await expect(create).not.toBeVisible();
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: title, exact: true })).toContainText('18:30');

  await selectDate(page, TODAY);
  await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
  await selectDate(page, YESTERDAY);
  await page.getByRole('button', { name: `Редактировать событие: ${title}`, exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Редактировать событие', exact: true });
  await expect(edit.getByLabel('Описание', { exact: true })).toHaveValue(
    'Вымышленная запись для сценария календаря.',
  );
  await edit.getByLabel('Название события', { exact: true }).fill(renamed);
  await edit.getByLabel('Время', { exact: true }).fill('19:00');
  await edit.getByRole('button', { name: 'Сохранить событие', exact: true }).click();
  await expect(edit).not.toBeVisible();
  await expect(page.getByRole('heading', { name: renamed, exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(page.getByRole('heading', { name: renamed, exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: renamed, exact: true })).toContainText('19:00');

  await page.getByRole('button', { name: `Удалить событие: ${renamed}`, exact: true }).click();
  const remove = page.getByRole('dialog', { name: 'Удалить событие?', exact: true });
  await remove.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(remove).not.toBeVisible();
  await expect(page.getByRole('heading', { name: renamed, exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Удалить событие: ${renamed}`, exact: true }).click();
  await remove.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(remove).not.toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(page.getByRole('heading', { name: renamed, exact: true })).toHaveCount(0);
});

test('календарь различает сегодня и выбор, переключает месяцы, годы и високосный февраль', async ({
  page,
}) => {
  await openPage(page, 'calendar');
  const today = page.getByRole('button', { name: /^12 декабря 2026/ });
  await expect(today).toHaveAttribute('aria-current', 'date');
  await expect(today).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /^11 декабря 2026/ }).click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(YESTERDAY);
  await expect(today).toHaveAttribute('aria-current', 'date');
  await expect(today).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', { name: /^11 декабря 2026/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByRole('button', { name: 'Следующий месяц', exact: true }).click();
  await expect(page.getByLabel('Год', { exact: true })).toHaveValue('2027');
  await expect(page.getByRole('button', { name: /^1 января 2027/ })).toBeVisible();
  await page.getByRole('button', { name: 'Предыдущий месяц', exact: true }).click();
  await expect(page.getByLabel('Год', { exact: true })).toHaveValue('2026');
  await page.getByLabel('Год', { exact: true }).fill('2028');
  await page.getByLabel('Год', { exact: true }).press('Enter');
  await page.getByLabel('Месяц', { exact: true }).selectOption({ label: 'Февраль' });
  await expect(page.getByRole('button', { name: /^29 февраля 2028/ })).toBeVisible();
  await page.getByLabel('Год', { exact: true }).fill('2027');
  await page.getByLabel('Год', { exact: true }).press('Enter');
  await expect(page.getByRole('button', { name: /^28 февраля 2027/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^29 февраля 2027/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(TODAY);
  await expect(today).toHaveAttribute('aria-current', 'date');
  await expect(today).toHaveAttribute('aria-pressed', 'true');

  // Today must also reset the visible month when the selected date is already today.
  await page.getByRole('button', { name: 'Следующий месяц', exact: true }).click();
  await expect(page.getByLabel('Месяц', { exact: true })).toHaveValue('1');
  await expect(page.getByLabel('Год', { exact: true })).toHaveValue('2027');
  await expect(page.getByLabel('Выбранная дата', { exact: true })).toHaveValue(TODAY);
  await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
  await expect(page.getByLabel('Месяц', { exact: true })).toHaveValue('12');
  await expect(page.getByLabel('Год', { exact: true })).toHaveValue('2026');
  await expect(today).toBeVisible();
  await expect(today).toHaveAttribute('aria-current', 'date');
  await expect(today).toHaveAttribute('aria-pressed', 'true');
});

for (const width of [360, 1440]) {
  test(`календарь и привычки доступны без горизонтального скролла: ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['calendar', 'habits'] as const) {
      await openPage(page, route);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await page
        .getByRole('button', {
          name: route === 'calendar' ? 'Добавить событие' : 'Добавить привычку',
          exact: true,
        })
        .click();
      const dialog = page.getByRole('dialog', {
        name: route === 'calendar' ? 'Новое событие' : 'Новая привычка',
        exact: true,
      });
      await expect(dialog).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
      await expect(dialog).not.toBeVisible();
    }
  });
}
