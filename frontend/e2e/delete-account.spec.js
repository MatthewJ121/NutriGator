import { test, expect } from '@playwright/test';

async function openDeleteModal(page, statuses = [200]) {
  const calls = [];
  await page.route(/^http:\/\/(localhost|127\.0\.0\.1):8000\//, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204 });
    const path = new URL(request.url()).pathname;
    if (path === '/api/profiles/auth/login') {
      return route.fulfill({ json: { user: { id: 'delete-user', email: 'd@example.com', name: 'D' } } });
    }
    if (path === '/api/profiles/auth/delete' && method === 'DELETE') {
      calls.push(request.postDataJSON());
      const status = statuses[Math.min(calls.length, statuses.length) - 1];
      if (status === 200) return route.fulfill({ json: { message: 'Account deactivated' } });
      return route.fulfill({ status, json: { detail: 'Failed' } });
    }
    if (path === '/api/profiles/premium') return route.fulfill({ json: { status: false } });
    if (path === '/api/goals') return route.fulfill({ json: { goals: [] } });
    if (method === 'GET') return route.fulfill({ status: 204 });
    return route.fulfill({ status: 404, json: { detail: 'Unmocked endpoint' } });
  });
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('d@example.com');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.getByRole('button', { name: 'Account settings' }).click();
  await page.getByRole('region', { name: 'Delete account' }).getByRole('button', { name: 'Delete account' }).click();
  return calls;
}

const modal = (page) => page.getByRole('dialog', { name: 'Delete your account?' });
const deleteButton = (page) => modal(page).getByRole('button', { name: 'Delete', exact: true });

test('pressing delete opens the modal with a warning and no delete option yet', async ({ page }) => {
  await openDeleteModal(page);
  await expect(modal(page)).toBeVisible();
  await expect(modal(page).getByText('This cannot be undone.', { exact: false })).toBeVisible();
  await expect(deleteButton(page)).toHaveCount(0);
});

test('delete appears after at least 7 characters', async ({ page }) => {
  await openDeleteModal(page);
  const password = modal(page).getByLabel('Password');
  await password.fill('abcdef');
  await expect(deleteButton(page)).toHaveCount(0);
  await password.fill('abcdefg');
  await expect(deleteButton(page)).toBeVisible();
});

test('a 403 hides delete until the password changes', async ({ page }) => {
  const calls = await openDeleteModal(page, [403, 200]);
  const password = modal(page).getByLabel('Password');
  await password.fill('WrongPass1!');
  await deleteButton(page).click();
  await expect(modal(page).getByRole('alert')).toHaveText('Incorrect password. Please re-enter it.');
  await expect(deleteButton(page)).toHaveCount(0);
  await password.fill('RightPass1!');
  await expect(deleteButton(page)).toBeVisible();
  await deleteButton(page).click();
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
  expect(calls).toEqual([{ password: 'WrongPass1!' }, { password: 'RightPass1!' }]);
});

for (const status of [200, 401]) {
  test(`a ${status} goes to the login page`, async ({ page }) => {
    await openDeleteModal(page, [status]);
    await modal(page).getByLabel('Password').fill('RightPass1!');
    await deleteButton(page).click();
    await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
  });
}

test('cancel closes the modal and sends nothing', async ({ page }) => {
  const calls = await openDeleteModal(page);
  await modal(page).getByLabel('Password').fill('RightPass1!');
  await modal(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(modal(page)).toHaveCount(0);
  expect(calls).toHaveLength(0);
});
