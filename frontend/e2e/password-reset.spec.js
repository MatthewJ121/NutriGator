import { test, expect } from '@playwright/test';
async function open(page,queryRoute=false) {
  await page.route('**/api/profiles/password/reset/validate?*',route=>route.fulfill({json:{valid:true}}));
  await page.goto(queryRoute?'/?screen=reset-password&token=test-token':'/reset-password?token=test-token');
  await expect(page.getByRole('heading',{name:'Reset Password',exact:true})).toBeVisible();
}
for(const query of ['', '?error=INVALID_TOKEN','?token=','?token=a&token=b']) {
  test(`invalid reset URL ${query}`,async({page})=>{
    await page.goto(`/reset-password${query}`); await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading',{name:'Login',exact:true})).toBeVisible();
  });
}
test('expired token hides the form and redirects',async({page})=>{
  let release; const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/profiles/password/reset/validate?*',async route=>{await gate;await route.fulfill({status:400,json:{detail:'Invalid token'}});});
  await page.goto('/reset-password?token=expired');
  await expect(page.getByLabel('New password',{exact:true})).toHaveCount(0);
  release(); await expect(page.getByRole('heading',{name:'Login',exact:true})).toBeVisible();
});
for(const queryRoute of [false,true]) {
  test(`password rules, save and confirmation; query route ${queryRoute}`,async({page})=>{
    await open(page,queryRoute);
    const password=page.getByLabel('New password',{exact:true});
    const confirm=page.getByLabel('Confirm new password');
    const save=page.getByRole('button',{name:'Save',exact:true});
    await expect(save).toBeDisabled();
    for(const value of ['abcdef1!','Abcdefg!','Abcdef12','Abcd 1!','Abc1!']) {
      await password.fill(value);await confirm.fill(value);await expect(save).toBeDisabled();
    }
    await password.fill('Abcde1!');await confirm.fill('Abcde2!');await expect(save).toBeDisabled();
    await confirm.fill('Abcde1!');await expect(save).toBeEnabled();await expect(password).toHaveClass('password-valid');
    let calls=0;
    await page.route('**/api/profiles/password/reset',async route=>{
      calls++;expect(route.request().postDataJSON()).toEqual({token:'test-token',newPassword:'Abcde1!'});
      await route.fulfill({json:null});
    });
    await save.click();await expect(page.getByRole('dialog')).toBeVisible();expect(calls).toBe(1);
    expect(new URL(page.url()).searchParams.has('token')).toBe(false);
    await page.getByRole('button',{name:'Okay'}).click();
    await expect(page.getByRole('heading',{name:'Login',exact:true})).toBeVisible();
  });
}
for(const status of [400,422,502]) {
  test(`save error ${status} cannot show success`,async({page})=>{
    await open(page);
    await page.getByLabel('New password',{exact:true}).fill('Abcde1!');
    await page.getByLabel('Confirm new password').fill('Abcde1!');
    await page.route('**/api/profiles/password/reset',route=>route.fulfill({status,json:{detail:status===400?'Invalid token':'Save failed'}}));
    await page.getByRole('button',{name:'Save',exact:true}).click();
    if(status===400) await expect(page.getByRole('heading',{name:'Login',exact:true})).toBeVisible();
    else await expect(page.getByRole('alert')).toContainText('Save failed');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
test('Escape closes confirmation and returns to login',async({page})=>{
  await open(page);
  await page.getByLabel('New password',{exact:true}).fill('Abcde1!');
  await page.getByLabel('Confirm new password').fill('Abcde1!');
  await page.route('**/api/profiles/password/reset',route=>route.fulfill({json:null}));
  await page.getByRole('button',{name:'Save',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.getByRole('heading',{name:'Login',exact:true})).toBeVisible();
});
