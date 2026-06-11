// One-off driver: login → dashboard → asset register → approvals, screenshotting each.
import { chromium } from '@playwright/test';

const BASE = 'http://localhost:5173';
const shot = (page, name) => page.screenshot({ path: `/tmp/sa-${name}.png`, fullPage: false });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

// login
await page.goto(`${BASE}/login`);
await page.getByLabel('User ID').fill('admin');
await page.getByLabel('Password').fill('Password1!');
await shot(page, '1-login');
await page.getByRole('button', { name: /sign in/i }).click();
await page.waitForURL(`${BASE}/`);
await page.getByText('Total Assets').waitFor({ timeout: 20000 });
await page.waitForTimeout(2500); // charts + alerts settle
await shot(page, '2-dashboard');

// asset register
await page.getByRole('link', { name: 'Asset Register' }).click();
await page.getByText('AST-00001').waitFor({ timeout: 20000 });
await shot(page, '3-assets');

// approvals (side-by-side movement compare)
await page.getByRole('link', { name: 'Approvals' }).click();
await page.getByText('approval level').first().waitFor({ timeout: 20000 });
await shot(page, '4-approvals');

console.log('DRIVE_OK');
await browser.close();
