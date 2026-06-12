// Verify the legacy-data + new-features build: dashboard, register, check-in/out, depreciation report.
import { chromium } from '@playwright/test';

const BASE = 'http://localhost:5173';
const shot = (page, name) => page.screenshot({ path: `/tmp/sa2-${name}.png`, fullPage: false });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

// login
await page.goto(`${BASE}/login`);
await page.getByLabel('User ID').fill('admin');
await page.getByLabel('Password').fill('Password1!');
await page.getByRole('button', { name: /sign in/i }).click();
await page.waitForURL(`${BASE}/`);
await page.getByText('Total Assets').waitFor({ timeout: 20000 });
await page.waitForTimeout(3000);
await shot(page, '1-dashboard');

// asset register with real data
await page.getByRole('link', { name: 'Asset Register' }).click();
await page.waitForTimeout(2500);
await shot(page, '2-register');

// check-in/out: select first two assets, issue them
await page.getByRole('link', { name: 'Check-In / Out' }).click();
await page.waitForTimeout(2000);
const checks = page.locator('tbody [aria-label="Select row"]');
await checks.first().waitFor({ timeout: 15000 });
await checks.nth(0).click();
await checks.nth(1).click();
await page.getByRole('button', { name: /check out \(/i }).click();
await page.getByRole('combobox', { name: /issue to/i }).click();
await page.getByRole('option').nth(1).click();
const due = page.getByLabel('Due back');
await due.fill('2026-07-15');
await page.getByLabel('Reference No').fill('REF-DEMO-001');
await shot(page, '3-checkout-dialog');
await page.getByRole('button', { name: /confirm check out/i }).click();
await page.getByText(/checked out 2 asset/i).waitFor({ timeout: 15000 });
await page.getByRole('tab', { name: /loans & returns/i }).click();
await page.waitForTimeout(1500);
await shot(page, '4-loans');

// depreciation report
await page.getByRole('link', { name: 'Reports' }).click();
await page.getByRole('button', { name: 'Depreciation Report' }).click();
await page.getByRole('button', { name: 'Report', exact: true }).click();
await page.waitForTimeout(3500);
await shot(page, '5-depreciation');

console.log('DRIVE2_OK');
await browser.close();
