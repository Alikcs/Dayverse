import { expect, test, type Page } from '@playwright/test';

const browserErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  browserErrors.length = 0;
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test.afterEach(() => {
  expect(browserErrors, 'Неожиданные ошибки браузера').toEqual([]);
});

test('первое посещение объясняет пользу профиля и ведёт к необязательной форме', async ({
  page,
}) => {
  await page.goto('/');
  const day = page.getByRole('region', { name: 'Сегодня', exact: true });
  const invitation = day.getByRole('link', { name: 'Давайте познакомимся', exact: true });
  await expect(invitation).toBeVisible();
  await expect(day.getByText('Сделайте это пространство своим.', { exact: true })).toBeVisible();
  await expect(day.getByText(/Имя поможет обращаться к вам лично, а интересы/)).toBeVisible();
  await expect(
    day.getByText('Без регистрации. Все поля можно оставить пустыми.', { exact: true }),
  ).toBeVisible();
  await invitation.click();
  await expect(page.getByLabel('Как к вам обращаться?')).toBeVisible();
  await expect(
    page.getByText('Несколько деталей, которые делают это место вашим. Всё необязательно.', {
      exact: true,
    }),
  ).toBeVisible();
});

test('знакомство можно пропустить, выбор сохраняется после перезагрузки', async ({ page }) => {
  await page.goto('/');
  const day = page.getByRole('region', { name: 'Сегодня', exact: true });
  await day.getByRole('button', { name: 'Пока пропустить', exact: true }).click();
  await expect(day.getByRole('link', { name: 'Давайте познакомимся', exact: true })).toHaveCount(0);
  await expect(day.getByRole('link', { name: 'Открыть профиль', exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Заполнение профиля' })).toHaveAttribute(
    'aria-valuenow',
    '0',
  );
  await page.reload();
  await expect(day.getByRole('link', { name: 'Давайте познакомимся', exact: true })).toHaveCount(0);
  await expect(day.getByRole('link', { name: 'Открыть профиль', exact: true })).toBeVisible();
});

const profileDetails: { name: string; fill: (page: Page) => Promise<void>; greeting?: string }[] = [
  {
    name: 'имя',
    fill: async (page) => {
      await page.getByLabel('Как к вам обращаться?').fill('Тест знакомства');
    },
    greeting: 'С возвращением, Тест знакомства.',
  },
  {
    name: 'дата рождения без имени',
    fill: async (page) => {
      await page.getByLabel('Дата рождения', { exact: true }).fill('1995-05-21');
    },
  },
  {
    name: 'интересы без имени',
    fill: async (page) => {
      await page.getByRole('button', { name: 'Наука', exact: true }).click();
    },
  },
  {
    name: 'аватар без имени',
    fill: async (page) => {
      await page.locator('input[type="file"]').setInputFiles({
        name: 'test-onboarding-avatar.png',
        mimeType: 'image/png',
        buffer: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
          'base64',
        ),
      });
      await expect(page.getByRole('button', { name: 'Удалить фото', exact: true })).toBeVisible();
    },
  },
];

for (const detail of profileDetails) {
  test(`приглашение не повторяется после заполнения: ${detail.name}`, async ({ page }) => {
    await page.goto('/#/profile');
    await detail.fill(page);
    await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
    await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
    await page.goto('/');
    const day = page.getByRole('region', { name: 'Сегодня', exact: true });
    await expect(day.getByRole('link', { name: 'Давайте познакомимся', exact: true })).toHaveCount(
      0,
    );
    await expect(day.getByRole('link', { name: 'Открыть профиль', exact: true })).toBeVisible();
    if (detail.greeting)
      await expect(day.getByRole('heading', { name: detail.greeting, exact: true })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Заполнение профиля' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    await page.reload();
    await expect(day.getByRole('link', { name: 'Давайте познакомимся', exact: true })).toHaveCount(
      0,
    );
    await expect(day.getByRole('link', { name: 'Открыть профиль', exact: true })).toBeVisible();
  });
}
