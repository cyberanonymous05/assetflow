import { expect, test } from '@playwright/test';

async function login(page: any, userId: string) {
  await page.goto('/login');
  await page.getByLabel('User ID').fill(userId);
  await page.getByLabel('Password').fill('Password1!');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByText('Dashboard')).toBeVisible({ timeout: 15_000 });
}

test('login → dashboard shows seeded KPIs', async ({ page }) => {
  await login(page, 'admin');
  await expect(page.getByText('Total Assets')).toBeVisible();
  await expect(page.getByText('Pending Movements')).toBeVisible();
  await expect(page.getByText('Pending Disposals')).toBeVisible();
});

test('asset register lists seeded assets and filters', async ({ page }) => {
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Asset Register' }).click();
  await expect(page.getByText('AST-00001')).toBeVisible({ timeout: 15_000 });
  const search = page.getByLabel('Global search').first();
  await search.fill('AST-00010');
  await search.press('Enter');
  await expect(page.getByText('AST-00010')).toBeVisible();
});

test('register a new asset end-to-end', async ({ page }) => {
  const code = `E2E-${Date.now()}`;
  await login(page, 'admin');
  await page.getByRole('link', { name: 'Asset Register' }).click();
  await page.getByRole('button', { name: /register asset/i }).click();

  await page.getByLabel('Asset Code *').fill(code);
  await page.getByLabel('Description *').fill('Playwright test asset');

  // cascade category to leaf
  for (const level of ['Category', 'Level 1', 'Level 2', 'Level 3']) {
    await page.getByRole('combobox', { name: level }).click();
    await page.getByRole('option').first().click();
  }
  // cascade location to room
  for (const level of ['Company', 'Site', 'Building', 'Floor', 'Room']) {
    await page.getByRole('combobox', { name: level }).click();
    await page.getByRole('option').first().click();
  }

  await page.getByRole('button', { name: /register asset/i }).click();
  await expect(page.getByText('Asset registered')).toBeVisible({ timeout: 15_000 });
});

test('approvals queue shows side-by-side from/to', async ({ page }) => {
  await login(page, 'approver1');
  await page.getByRole('link', { name: 'Approvals' }).click();
  await expect(page.getByText('From').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('To').first()).toBeVisible();
});
