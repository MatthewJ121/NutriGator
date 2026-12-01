import { test, expect } from '@playwright/test';

async function openPasswordForm(page, updateStatus = 200) {
  const calls = [];
  await page.route(/^http:\/\/(localhost|127\.0\.0\.1):8000\//, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204 });
    const path = new URL(request.url()).pathname;
    if (path === '/api/profiles/auth/login') {
      return route.fulfill({ json: { user: { id: 'pw-user', email: 'pw@example.com', name: 'Pw' } } });
    }
    if (path === '/api/profiles/password/update') {
      calls.push(request.postDataJSON());
      if (updateStatus === 200) return route.fulfill({ json: null });
      return route.fulfill({ status: updateStatus, json: { detail: 'Request failed' } });
    }
    if (path === '/api/profiles/premium') return route.fulfill({ json: { status: false } });
    if (path === '/api/goals') return route.fulfill({ json: { goals: [] } });
    if (method === 'GET') return route.fulfill({ status: 204 });
    return route.fulfill({ status: 404, json: { detail: 'Unmocked endpoint' } });
  });
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('pw@example.com');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.getByRole('button', { name: 'Account settings' }).click();
  await page.getByRole('button', { name: 'Change password' }).click();
  return calls;
}

async function fillForm(page, current, first, second) {
  await page.getByLabel('Current password').fill(current);
  await page.getByLabel('New password', { exact: true }).fill(first);
  await page.getByLabel('Confirm new password').fill(second);
}

const save = (page) => page.getByRole('button', { name: 'Save', exact: true });

test('save fails when the two new passwords do not match', async ({ page }) => {
  const calls = await openPasswordForm(page);
  await fillForm(page, 'OldPass1!', 'NewPass1!', 'NewPass2!');
  await expect(page.getByText('Passwords do not match.')).toBeVisible();
  await expect(save(page)).toBeDisabled();
  expect(calls).toHaveLength(0);
});

for (const [name, password] of [
  ['missing a capital letter', 'newpass1!'],
  ['missing a number', 'NewPass!!'],
  ['missing a special character', 'NewPass12'],
  ['with a whitespace', 'New Pass1!'],
  ['under 7 characters', 'Np1!'],
]) {
  test(`password ${name} fails`, async ({ page }) => {
    const calls = await openPasswordForm(page);
    await fillForm(page, 'OldPass1!', password, password);
    await expect(save(page)).toBeDisabled();
    expect(calls).toHaveLength(0);
  });
}

test('a valid password saves and closes the form', async ({ page }) => {
  const calls = await openPasswordForm(page);
  await fillForm(page, 'OldPass1!', 'NewPass1!', 'NewPass1!');
  await expect(page.getByLabel('New password', { exact: true })).toHaveClass(/password-valid/);
  await save(page).click();
  await expect(page.getByText('Your password was updated.')).toBeVisible();
  await expect(page.getByLabel('Current password')).toHaveCount(0);
  expect(calls).toEqual([{ current1: 'OldPass1!', current2: 'OldPass1!', new: 'NewPass1!' }]);
});

test('cancel makes no changes', async ({ page }) => {
  const calls = await openPasswordForm(page);
  await fillForm(page, 'OldPass1!', 'NewPass1!', 'NewPass1!');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByLabel('Current password')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Change password' })).toBeVisible();
  expect(calls).toHaveLength(0);
});

test('a 403 says the current password is wrong and keeps the form open', async ({ page }) => {
  await openPasswordForm(page, 403);
  await fillForm(page, 'WrongPass1!', 'NewPass1!', 'NewPass1!');
  await save(page).click();
  await expect(page.getByRole('alert')).toHaveText('Your current password is incorrect.');
  await expect(page.getByLabel('Current password')).toBeVisible();
});

test('a 401 goes back to the login page', async ({ page }) => {
  await openPasswordForm(page, 401);
  await fillForm(page, 'OldPass1!', 'NewPass1!', 'NewPass1!');
  await save(page).click();
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
});
