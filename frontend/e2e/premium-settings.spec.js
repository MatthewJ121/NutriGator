import { test, expect } from '@playwright/test';

async function openSettings(page, { premium = false, putStatus = 200, open = true } = {}) {
  const puts = [];
  await page.route(/^http:\/\/(localhost|127\.0\.0\.1):8000\//, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204 });
    const path = new URL(request.url()).pathname;
    if (path === '/api/profiles/auth/login') {
      return route.fulfill({ json: { user: { id: 'premium-user', email: 'p@example.com', name: 'P' } } });
    }
    if (path === '/api/profiles/premium' && method === 'GET') {
      return route.fulfill({ json: { status: premium } });
    }
    if (path === '/api/profiles/premium' && method === 'PUT') {
      puts.push(request.postDataJSON());
      if (putStatus === 204) return route.fulfill({ status: 204 });
      if (putStatus !== 200) return route.fulfill({ status: putStatus, json: { detail: 'Failed' } });
      return route.fulfill({ json: { message: 'Premium status updated', status: request.postDataJSON().state } });
    }
    if (path === '/api/goals') return route.fulfill({ json: { goals: [] } });
    if (method === 'GET') return route.fulfill({ status: 204 });
    return route.fulfill({ status: 404, json: { detail: 'Unmocked endpoint' } });
  });
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('p@example.com');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  if (open) {
    await page.getByRole('button', { name: 'Account settings' }).click();
  }
  return puts;
}

const premiumSection = (page) => page.getByRole('region', { name: 'Premium' });

test('subscribe button is shown to a non-premium user', async ({ page }) => {
  await openSettings(page, { premium: false });
  await expect(premiumSection(page).getByRole('button', { name: 'Subscribe' })).toBeVisible();
  await expect(premiumSection(page).getByRole('button', { name: 'Unsubscribe' })).toHaveCount(0);
  await expect(premiumSection(page).getByText('AI food recommendations', { exact: false })).toBeVisible();
});

test('unsubscribe button is shown to a premium user', async ({ page }) => {
  await openSettings(page, { premium: true });
  await expect(premiumSection(page).getByRole('button', { name: 'Unsubscribe' })).toBeVisible();
  await expect(premiumSection(page).getByRole('button', { name: 'Subscribe', exact: true })).toHaveCount(0);
});

test('pressing cancel sends nothing and closes the modal', async ({ page }) => {
  const puts = await openSettings(page);
  await premiumSection(page).getByRole('button', { name: 'Subscribe' }).click();
  await expect(page.getByRole('dialog', { name: 'Subscribe to Premium?' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(puts).toHaveLength(0);
});

test('confirming subscribe sends true and switches the button', async ({ page }) => {
  const puts = await openSettings(page);
  await premiumSection(page).getByRole('button', { name: 'Subscribe' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('You are now subscribed to Premium.')).toBeVisible();
  await expect(premiumSection(page).getByRole('button', { name: 'Unsubscribe' })).toBeVisible();
  expect(puts).toEqual([{ state: true }]);
});

test('confirming unsubscribe with a 204 sends false and switches the button', async ({ page }) => {
  const puts = await openSettings(page, { premium: true, putStatus: 204 });
  await premiumSection(page).getByRole('button', { name: 'Unsubscribe' }).click();
  await expect(page.getByRole('dialog', { name: 'Cancel Premium?' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByText('Your Premium subscription was cancelled.')).toBeVisible();
  await expect(premiumSection(page).getByRole('button', { name: 'Subscribe' })).toBeVisible();
  expect(puts).toEqual([{ state: false }]);
});

for (const status of [400, 403, 500, 502]) {
  test(`a ${status} shows an error and keeps the button`, async ({ page }) => {
    await openSettings(page, { putStatus: status });
    await premiumSection(page).getByRole('button', { name: 'Subscribe' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
    await expect(page.getByRole('alert')).toHaveText('The request failed. Please try again.');
    await expect(premiumSection(page).getByRole('button', { name: 'Subscribe' })).toBeVisible();
  });
}

test('a 401 when saving goes back to login', async ({ page }) => {
  await openSettings(page, { putStatus: 401 });
  await premiumSection(page).getByRole('button', { name: 'Subscribe' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
});

test('a 401 when loading goes back to login', async ({ page }) => {
  await openSettings(page, { open: false });
  await expect(page.getByText('AI recommendations are a premium feature.', { exact: false })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.route('**/api/profiles/premium', (route) => route.fulfill({ status: 401, json: { detail: 'Expired' } }));
  await page.getByRole('button', { name: 'Account settings' }).click();
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
});
