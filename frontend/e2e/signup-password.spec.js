import { test, expect } from '@playwright/test';

async function openSignUp(page) {
  const calls = [];
  await page.route(/^http:\/\/(localhost|127\.0\.0\.1):8000\//, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204 });
    const path = new URL(request.url()).pathname;
    calls.push({ path, body: request.postDataJSON() });
    if (path === '/api/profiles/auth/register') return route.fulfill({ status: 201, json: { message: 'Created' } });
    return route.fulfill({ status: 404, json: { detail: 'Unmocked endpoint' } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await page.getByLabel('Name').fill('Albert Gator');
  await page.getByLabel('Email').fill('albert@ufl.edu');
  return calls;
}

const failing = [
  ['missing a capital letter', 'abcdef1!', 'Password must include a capital letter.'],
  ['missing a number', 'Abcdefg!', 'Password must include a number.'],
  ['missing a special character', 'Abcdef12', 'Password must include a special character.'],
  ['with a whitespace', 'Abcd 1!x', 'Password must not contain whitespace.'],
  ['under 7 characters', 'Ab1!', 'Password must contain at least 7 characters.'],
];

for (const [name, password, message] of failing) {
  test(`password ${name} fails`, async ({ page }) => {
    const calls = await openSignUp(page);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm Password').fill(password);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create Account', exact: true })).toBeDisabled();
    await expect(page.getByLabel('Password', { exact: true })).not.toHaveClass(/password-valid/);
    expect(calls).toHaveLength(0);
  });
}

test('each missing requirement shows until it is fixed', async ({ page }) => {
  await openSignUp(page);
  const password = page.getByLabel('Password', { exact: true });
  const messages = page.locator('#signup-password-requirements .password-warning');
  await password.fill('abc');
  await expect(messages).toHaveCount(4);
  await password.fill('Abc');
  await expect(messages).toHaveCount(3);
  await password.fill('Abc1');
  await expect(messages).toHaveCount(2);
  await password.fill('Abc1!');
  await expect(messages).toHaveText(['Password must contain at least 7 characters.']);
  await password.fill('Abcde1!');
  await expect(messages).toHaveCount(0);
});

test('password with all requirements turns green and creates the account', async ({ page }) => {
  const calls = await openSignUp(page);
  const password = page.getByLabel('Password', { exact: true });
  await password.fill('Abcde1!');
  await page.getByLabel('Confirm Password').fill('Abcde1!');
  await expect(password).toHaveClass(/password-valid/);
  await page.getByRole('button', { name: 'Create Account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Account Created' })).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0].body.password).toBe('Abcde1!');
});
