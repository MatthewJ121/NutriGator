import { test, expect } from '@playwright/test';
async function open(page) {
  await page.goto('/');
  await page.getByRole('button',{name:'Forgot Password?',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Forgot your password?'});
  await expect(dialog).toBeVisible();
  return dialog;
}
test('Cancel and Escape close the modal without requests',async({page})=>{
  let calls=0;
  await page.route('**/api/profiles/password/forgot',route=>{calls++;return route.fulfill({json:{}});});
  const dialog=await open(page);
  await expect(dialog.getByLabel('Account email')).toBeFocused();
  await dialog.getByLabel('Account email').fill('person@example.com');
  await dialog.getByRole('button',{name:'Cancel'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Forgot Password?',exact:true})).toBeFocused();
  await page.getByRole('button',{name:'Forgot Password?',exact:true}).click();
  await expect(dialog.getByLabel('Account email')).toHaveValue('');
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(calls).toBe(0);
});
for(const status of [200,204,400,404,500]) {
  test(`response ${status} uses identical neutral confirmation`,async({page})=>{
    let calls=0;
    await page.route('**/api/profiles/password/forgot',async route=>{
      calls++; expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toEqual({email:'person@example.com'});
      expect(route.request().headers()['content-type']).toBe('application/json');
      await route.fulfill({status,...(status===204?{}:{json:{detail:'SECRET provider response'}})});
    });
    const dialog=await open(page);
    await expect(dialog.getByRole('button',{name:'Send',exact:true})).toBeDisabled();
    await dialog.getByLabel('Account email').fill('person@example.com');
    await dialog.getByRole('button',{name:'Send',exact:true}).click();
    const confirmation=page.getByRole('dialog',{name:'Check your email'});
    await expect(confirmation).toContainText('If that email belongs to an active account');
    await expect(confirmation).not.toContainText('SECRET');
    await expect(confirmation.getByRole('button',{name:'Okay'})).toBeFocused();
    expect(calls).toBe(1);
    await confirmation.getByRole('button',{name:'Okay'}).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading',{name:'Login',exact:true})).toBeVisible();
  });
}
test('network failure uses neutral confirmation',async({page})=>{
  await page.route('**/api/profiles/password/forgot',route=>route.abort());
  const dialog=await open(page);
  await dialog.getByLabel('Account email').fill('person@example.com');
  await dialog.getByRole('button',{name:'Send',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Check your email'})).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('invalid email sends no request and pending send cannot repeat',async({page})=>{
  let calls=0; let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/profiles/password/forgot',async route=>{calls++;await gate;await route.fulfill({json:{}});});
  const dialog=await open(page);
  await dialog.getByLabel('Account email').fill('not-an-email');
  await dialog.getByRole('button',{name:'Send',exact:true}).click(); expect(calls).toBe(0);
  await dialog.getByLabel('Account email').fill('person@example.com');
  await dialog.getByRole('button',{name:'Send',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'Sending…'})).toBeDisabled();
  await expect.poll(()=>calls).toBe(1);
  release(); await expect(page.getByRole('dialog',{name:'Check your email'})).toBeVisible();
  expect(calls).toBe(1);
});
