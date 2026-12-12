import { test, expect } from '@playwright/test';

test('профиль из схемы этапа 2 переносится без сброса личных полей', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#/profile');
  await page.getByLabel('Как к вам обращаться?').fill('Тест переноса старой версии');
  await page.getByRole('button', { name: 'Наука', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  const before = await page.evaluate(() => {
    const key = 'dayverse:/:state';
    const value = JSON.parse(localStorage.getItem(key)!);
    const legacy = {
      ...value,
      schemaVersion: 1,
      data: {
        profile: value.data.profile,
        settings: value.data.settings,
        onboardingDismissed: value.data.onboardingDismissed,
      },
    };
    localStorage.setItem(key, JSON.stringify(legacy));
    return { installationId: value.installationId, revision: value.revision };
  });
  await page.reload();
  await expect(page.getByLabel('Как к вам обращаться?')).toHaveValue('Тест переноса старой версии');
  await expect(page.getByRole('button', { name: 'Наука', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('dayverse:/:state')!).schemaVersion),
  ).toBe(1);
  await page.getByLabel('Как к вам обращаться?').fill('Тест переноса после сохранения');
  await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click();
  await expect(page.getByText('Профиль сохранён', { exact: true })).toBeVisible();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('dayverse:/:state')!));
  expect(after.schemaVersion).toBeGreaterThanOrEqual(2);
  expect(after.installationId).toBe(before.installationId);
  expect(after.revision).toBe(before.revision + 1);
  expect(errors).toEqual([]);
});
