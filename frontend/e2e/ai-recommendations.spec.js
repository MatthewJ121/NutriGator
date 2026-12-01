import { test, expect } from '@playwright/test';

async function setup(page, options = {}) {
  const state = {
    requests: [],
    premium: options.premium ?? true,
    hasHistory: options.hasHistory ?? true,
    recommendStatus: options.recommendStatus ?? 200,
    chatStatus: options.chatStatus ?? 200,
    replies: 0,
  };

  await page.route(/^http:\/\/(localhost|127\.0\.0\.1):8000\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204 });
    state.requests.push({ path, method, body: request.postDataJSON() });

    if (path === '/api/profiles/auth/login') {
      return route.fulfill({ json: { user: { id: 'ai-user', email: 'ai@example.com', name: 'Ai' } } });
    }
    if (path === '/api/profiles/auth/logout') return route.fulfill({ json: { message: 'Logged out' } });
    if (path === '/api/profiles/premium') {
      return state.premium === 'expired'
        ? route.fulfill({ status: 401, json: { detail: 'Expired session' } })
        : route.fulfill({ json: { status: state.premium } });
    }
    if (path === '/api/meals/history') {
      return state.hasHistory
        ? route.fulfill({ json: { history: { '2026-11-12': [{ meal_id: 1, food_name: 'Rice' }] }, message: 'Retrieved 1 meals' } })
        : route.fulfill({ status: 204 });
    }
    if (path === '/api/recommend') {
      if (state.recommendStatus !== 200) {
        return route.fulfill({ status: state.recommendStatus, json: { detail: 'Blocked' } });
      }
      return route.fulfill({ json: { role: 'model', text: 'Try adding more protein at breakfast.' } });
    }
    if (path === '/api/chat') {
      if (state.chatStatus !== 200) {
        return route.fulfill({ status: state.chatStatus, json: { detail: 'Blocked' } });
      }
      const body = request.postDataJSON();
      state.replies += 1;
      return route.fulfill({
        json: [
          ...body.history,
          { role: 'user', text: body.new_message },
          { role: 'model', text: `Reply ${state.replies}` },
        ],
      });
    }
    if (path.startsWith('/api/goals')) return route.fulfill({ json: { goals: [] } });
    if (method === 'GET') return route.fulfill({ status: 204 });
    return route.fulfill({ status: 404, json: { detail: 'Unmocked endpoint' } });
  });

  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('ai@example.com');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  if (state.premium !== 'expired') {
    await expect(page.getByRole('region', { name: 'AI recommendations' })).toBeVisible();
  }
  return state;
}

const externalCalls = (state) =>
  state.requests.filter((r) => r.path === '/api/recommend' || r.path === '/api/chat');

test('no meal history means no external calls', async ({ page }) => {
  const state = await setup(page, { hasHistory: false });
  await page.getByRole('button', { name: 'Get Recommendation' }).click();
  await expect(page.getByRole('alert')).toHaveText('Log at least one meal to get a recommendation.');
  expect(state.requests.some((r) => r.path === '/api/meals/history')).toBeTruthy();
  expect(externalCalls(state)).toHaveLength(0);
});

test('recommendation and chat show every message on the correct side', async ({ page }) => {
  const state = await setup(page);
  await page.getByRole('button', { name: 'Get Recommendation' }).click();
  await page.getByRole('button', { name: /Try adding more protein/ }).click();

  const chat = page.getByRole('dialog', { name: 'AI chat' });
  for (const text of ['What should I eat?', 'Any snacks?', 'Thanks!']) {
    await chat.getByLabel('Message').fill(text);
    await chat.getByRole('button', { name: 'Send' }).click();
    await expect(chat.locator('.aiWaiting')).toHaveCount(0);
  }

  const bubbles = chat.locator('.aiBubble');
  await expect(bubbles).toHaveText([
    'Try adding more protein at breakfast.',
    'What should I eat?', 'Reply 1',
    'Any snacks?', 'Reply 2',
    'Thanks!', 'Reply 3',
  ]);
  await expect(chat.locator('.aiUser')).toHaveCount(3);
  await expect(chat.locator('.aiModel')).toHaveCount(4);

  const userBox = await chat.locator('.aiUser').first().boundingBox();
  const modelBox = await chat.locator('.aiModel').first().boundingBox();
  expect(userBox.x).toBeGreaterThan(modelBox.x);

  const lastChat = state.requests.filter((r) => r.path === '/api/chat').pop();
  expect(lastChat.body.history).toHaveLength(5);
  expect(lastChat.body.new_message).toBe('Thanks!');

  const writes = state.requests.filter((r) => r.method !== 'GET' && !r.path.startsWith('/api/profiles/auth') && r.path !== '/api/chat');
  expect(writes).toHaveLength(0);

  await chat.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.getByLabel('Email', { exact: true }).fill('ai@example.com');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await page.getByRole('button', { name: /Reply 3/ }).click();
  await expect(page.locator('.aiBubble')).toHaveCount(7);
});

test('long chats can scroll to older messages', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Get Recommendation' }).click();
  await page.getByRole('button', { name: /Try adding more protein/ }).click();
  const chat = page.getByRole('dialog', { name: 'AI chat' });
  for (let i = 1; i <= 8; i++) {
    await chat.getByLabel('Message').fill(`Question ${i}`);
    await chat.getByRole('button', { name: 'Send' }).click();
    await expect(chat.locator('.aiWaiting')).toHaveCount(0);
  }
  const list = chat.locator('.aiMessages');
  const sizes = await list.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  await list.evaluate((el) => { el.scrollTop = 0; });
  await expect(chat.getByText('Try adding more protein at breakfast.')).toBeInViewport();
});

test('non-premium users never see the button and nothing is called', async ({ page }) => {
  const state = await setup(page, { premium: false });
  await expect(page.getByText('AI recommendations are a premium feature.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get Recommendation' })).toHaveCount(0);
  expect(state.requests.filter((r) => r.path === '/api/meals/history')).toHaveLength(0);
  expect(externalCalls(state)).toHaveLength(0);
});

test('401 on the premium check goes back to login', async ({ page }) => {
  await setup(page, { premium: 'expired' });
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
});

test('a 403 from recommend switches to the premium message', async ({ page }) => {
  const state = await setup(page, { recommendStatus: 403 });
  await page.getByRole('button', { name: 'Get Recommendation' }).click();
  await expect(page.getByText('AI recommendations are a premium feature.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get Recommendation' })).toHaveCount(0);
  expect(state.requests.filter((r) => r.path === '/api/chat')).toHaveLength(0);
});

test('401 on recommend goes back to login', async ({ page }) => {
  await setup(page, { recommendStatus: 401 });
  await page.getByRole('button', { name: 'Get Recommendation' }).click();
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
});

test('401 on chat goes back to login', async ({ page }) => {
  await setup(page, { chatStatus: 401 });
  await page.getByRole('button', { name: 'Get Recommendation' }).click();
  await page.getByRole('button', { name: /Try adding more protein/ }).click();
  const chat = page.getByRole('dialog', { name: 'AI chat' });
  await chat.getByLabel('Message').fill('Hello');
  await chat.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByRole('button', { name: 'Log In', exact: true })).toBeVisible();
});
