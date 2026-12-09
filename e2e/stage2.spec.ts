import { test, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const browserErrors: string[] = [];

test.beforeEach(async ({ page, context }) => {
  browserErrors.length = 0;
  const watch = (tab: typeof page) => {
    tab.on('pageerror', (error) => browserErrors.push(error.message));
    tab.on('console', (message) => {
      if (message.type() === 'error') browserErrors.push(message.text());
    });
  };
  watch(page);
  context.on('page', watch);
});

test.afterEach(() => {
  expect(browserErrors, 'Неожиданные ошибки браузера').toEqual([]);
});

test('профиль, интересы и настройки сохраняются после перезагрузки', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Тестовый пользователь');
  await page.getByLabel('Дата рождения', { exact: true }).fill('1995-05-21');
  const interest = page.getByRole('button', { name: 'Наука', exact: true });
  await interest.click();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Тестовый пользователь');
  await expect(page.getByLabel('Дата рождения', { exact: true })).toHaveValue('1995-05-21');
  await expect(interest).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Близнецы', { exact: true })).toBeVisible();

  await page.goto('/#/settings');
  await page.getByLabel('Название приложения', { exact: true }).fill('Тестовое пространство');
  await page.getByText('Тёмная', { exact: true }).click();
  await expect(page.getByRole('radio', { name: /Тёмная/ })).toBeChecked();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.getByLabel('Название приложения', { exact: true })).toHaveValue(
    'Тестовое пространство',
  );
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page).toHaveTitle(/Тестовое пространство/);
});

test('системная тема следует за настройкой устройства', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Включить светлую тему' })).toBeVisible();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Включить тёмную тему' })).toBeVisible();
});

test('будущая дата рождения отклоняется без потери введённых полей', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Тест валидации');
  await page.getByLabel('Дата рождения', { exact: true }).fill('2099-01-01');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(
    page.getByText('Укажите настоящую дату, не позднее сегодняшнего дня.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Тест валидации');
  await expect(page.getByText('Профиль сохранён', { exact: true })).toHaveCount(0);
});

test('сброс требует подтверждения и не удаляет чужие данные', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Тест сброса');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('another-app:test', 'keep'));
  await page.goto('/#/settings');
  const reset = page.getByRole('button', { name: 'Очистить пространство', exact: true });
  await reset.click();
  const dialog = page.getByRole('dialog', { name: 'Начать с чистого листа?' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Удалить мои данные' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(reset).toBeFocused();
  await reset.click();
  await dialog
    .getByRole('checkbox', { name: 'Я понимаю, что локальные данные будут удалены' })
    .check();
  await dialog.getByRole('button', { name: 'Удалить мои данные' }).click();
  await expect(dialog).not.toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('another-app:test'))).toBe('keep');
  await page.goto('/#/profile');
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('');
});

test('без Web Locks редактирует только одна вкладка', async ({ page, context }) => {
  await context.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'locks', { configurable: true, value: undefined }),
  );
  await page.goto('/#/profile');
  await expect(page.getByLabel('Как к вам обращаться?')).toBeEnabled();
  const other = await context.newPage();
  await other.goto('/#/profile');
  await expect(
    other.getByRole('button', { name: 'Сохранить изменения', exact: true }),
  ).toBeDisabled();
  await page.close();
  await other.getByRole('button', { name: 'Загрузить сохранённую версию', exact: true }).click();
  await expect(other.getByLabel('Как к вам обращаться?')).toBeEnabled();
  await other.getByLabel('Как к вам обращаться?').fill('Тест совместимости');
  await other.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(other.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await other.close();
});

test('аватар сохраняется в IndexedDB и удаляется', async ({ page }) => {
  await page.goto('/#/profile');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'test-avatar.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64',
    ),
  });
  await expect(page.getByRole('button', { name: 'Удалить фото', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('img[src^="blob:"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'Удалить фото', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Как к вам обращаться?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Удалить фото', exact: true })).toHaveCount(0);
  await expect(page.locator('img[src^="blob:"]')).toHaveCount(0);
});

test('ошибочный необязательный файл можно отменить и сохранить профиль', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Тест отмены файла');
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: 'unsupported.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    });
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Отменить выбор фото', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Тест отмены файла');
});

test('production работает в подпапке и изолирует её локальные данные', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Корневой тест');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.goto('/test-repo/#/profile');
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('');
  await page.getByLabel('Как к вам обращаться?').fill('Тест подпапки');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Тест подпапки');
  await page.goto('/#/profile');
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Корневой тест');
});

test('повреждённые данные не перезаписываются, доступны экспорт и восстановление', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('dayverse:/:state', '{broken-json'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Давайте сохраним ваши данные' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('dayverse:/:state'))).toBe('{broken-json');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать данные для восстановления' }).click();
  expect((await download).suggestedFilename()).toMatch(/\.json$/);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Создать новое пространство' }).click();
  await expect(page.getByRole('heading', { name: 'Давайте сохраним ваши данные' })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Основная навигация' })).toBeVisible();
});

test('ошибка квоты не выдаётся за успешное сохранение', async ({ page }) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Не сохранено');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.endsWith(':state')) throw new DOMException('Test quota', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Не сохранено');
  await page.reload();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('');
});

test('новая версия из другой вкладки не затирает несохранённую форму', async ({
  page,
  context,
}) => {
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Черновик второй вкладки');
  const other = await context.newPage();
  await other.goto('/#/profile');
  await other.getByLabel('Как к вам обращаться?').fill('Сохранённая версия');
  await other.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(other.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  await expect(page.getByText('Данные изменились в другой вкладке', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Черновик второй вкладки');
  await expect(
    page.getByRole('button', { name: 'Сохранить изменения', exact: true }),
  ).toBeDisabled();
  await other.close();
});

for (const width of [360, 768, 1440]) {
  test(`адаптивность и отсутствие сторонних запросов: ${width}px`, async ({ page }) => {
    const external: string[] = [];
    page.on('request', (request) => {
      if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/))
        external.push(request.url());
    });
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const route of ['/', '/#/profile', '/#/settings']) {
      await page.goto(route);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      if (route === '/') {
        mkdirSync('.local/qa', { recursive: true });
        await page.screenshot({
          path: `.local/qa/home-${width}.png`,
          fullPage: true,
          animations: 'disabled',
        });
      }
    }
    expect(external).toEqual([]);
  });
}
