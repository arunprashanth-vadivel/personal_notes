import { type Page, expect, test } from '@playwright/test';

// Two tabs in one browser profile = two "devices" for the zero-setup local demo.

async function start(p: Page) {
  await p.goto('/');
  await p.getByRole('button', { name: /Start local demo/ }).click();
  await expect(p.getByRole('navigation', { name: 'Notebooks' })).toBeVisible({ timeout: 30_000 });
}

const pageList = (p: Page) => p.getByRole('region', { name: 'Pages' });

/** New page, then type its title: the cursor must be in the NEW page's (empty) title. */
async function newPage(p: Page, title: string) {
  await p.getByRole('button', { name: 'New page' }).click();
  const input = p.getByLabel('Page title');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await p.keyboard.type(title);
}

test('a page made on the laptop appears on the phone, and both can type in it', async ({ context }) => {
  const laptop = await context.newPage();
  const phone = await context.newPage();
  await start(laptop);
  await start(phone);

  // Both devices start from the same first notebook and welcome page
  for (const p of [laptop, phone]) {
    await expect(p.getByRole('button', { name: 'My notebook', exact: true })).toBeVisible();
    await expect(pageList(p).getByRole('button', { name: /^Welcome(?! options)/ })).toBeVisible();
  }

  // Laptop: new page with a title and text
  await newPage(laptop, 'Shopping list');
  await laptop.getByLabel('Page text').click();
  await laptop.keyboard.type('Buy milk');

  await expect(pageList(laptop).getByRole('button', { name: /^Welcome(?! options)/ })).toBeVisible();

  // Phone: the page shows up in the list within moments; open it and see the text
  const onPhone = pageList(phone).getByRole('button', { name: /^Shopping list(?! options)/ });
  await expect(onPhone).toBeVisible({ timeout: 3_000 });
  await onPhone.click();
  await expect(phone.getByLabel('Page text')).toContainText('Buy milk', { timeout: 3_000 });

  // Phone types; laptop sees it
  await phone.getByLabel('Page text').click();
  await phone.keyboard.press('End');
  await phone.keyboard.type(' and bread');
  await expect(laptop.getByLabel('Page text')).toContainText('Buy milk and bread', { timeout: 3_000 });

  // Formatting from the toolbar syncs too
  await laptop.getByLabel('Page text').click();
  await laptop.keyboard.press('End');
  await laptop.keyboard.press('Enter');
  await laptop.getByRole('button', { name: 'Heading 2' }).click();
  await laptop.keyboard.type('Later');
  await expect(phone.getByLabel('Page text').locator('h2')).toHaveText('Later', { timeout: 3_000 });
});

test('notebooks and sections can be made, renamed, reordered and deleted to the trash', async ({ context }) => {
  const p = await context.newPage();
  await start(p);
  const nav = p.getByRole('navigation', { name: 'Notebooks' });

  // New notebook, named straight away
  await nav.getByRole('button', { name: 'New notebook' }).click();
  await p.getByLabel('Notebook name').fill('Work');
  await p.keyboard.press('Enter');
  await expect(nav.getByRole('button', { name: 'Work', exact: true })).toBeVisible();
  await expect(pageList(p).getByRole('heading', { name: 'General' })).toBeVisible();

  // Rename its section from the row menu
  await nav.getByRole('button', { name: 'General options' }).last().click();
  await p.getByRole('menuitem', { name: 'Rename' }).click();
  await p.getByLabel('Section name').fill('Meetings');
  await p.keyboard.press('Enter');
  await expect(pageList(p).getByRole('heading', { name: 'Meetings' })).toBeVisible();

  // Move the new notebook above the first one
  await nav.getByRole('button', { name: 'Work options' }).click();
  await p.getByRole('menuitem', { name: 'Move up' }).click();
  const names = await nav.locator('button.font-medium').allTextContents();
  expect(names.slice(0, 2)).toEqual(['Work', 'My notebook']);

  // Two pages; the newest is on top
  await newPage(p, 'Weekly sync');
  await newPage(p, 'Client call');
  const titles = pageList(p).locator('li span.truncate');
  await expect(titles).toHaveText(['Client call', 'Weekly sync']);

  // Delete a page: it goes to the trash, and comes back with Restore
  await pageList(p).getByRole('button', { name: 'Client call options' }).click();
  await p.getByRole('menuitem', { name: 'Delete page' }).click();
  await expect(titles).toHaveText(['Weekly sync']);
  await nav.getByRole('button', { name: /^Trash/ }).click();
  const trash = p.getByRole('region', { name: 'Trash' });
  await expect(trash.getByText('Client call')).toBeVisible();
  await trash.getByRole('button', { name: 'Restore' }).click();
  await expect(trash.getByText('Trash is empty')).toBeVisible();
  await nav.getByRole('button', { name: 'Meetings', exact: true }).click();
  await expect(titles).toHaveText(['Client call', 'Weekly sync']);
});

test('a fresh tab restores notebooks and pages from the encrypted cloud copy', async ({ context }) => {
  const first = await context.newPage();
  await start(first);
  await newPage(first, 'Restored after reinstall');
  await first.getByLabel('Page text').click();
  await first.keyboard.type('This came back from the cloud copy.');
  await first.getByRole('button', { name: 'Sync now' }).click();
  await first.waitForTimeout(500);
  await first.close();

  const fresh = await context.newPage();
  await start(fresh);
  await pageList(fresh).getByRole('button', { name: /^Restored after reinstall(?! options)/ }).click();
  await expect(fresh.getByLabel('Page text')).toContainText('This came back from the cloud copy.', { timeout: 10_000 });

  // what the browser stores as the "cloud" holds no readable note text
  const stored = await fresh.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pn-app-cloud:')).map((k) => localStorage.getItem(k)).join(''));
  expect(stored).not.toContain('Restored after reinstall');
  expect(stored).not.toContain('came back');
});

test('on a phone-sized screen the panes become steps with back buttons', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByRole('button', { name: /Start local demo/ }).click();
  await expect(pageList(p)).toBeVisible({ timeout: 30_000 });
  await pageList(p).getByRole('button', { name: /^Welcome(?! options)/ }).click();
  await expect(p.getByLabel('Page text')).toContainText('Welcome to Personal Notes');
  await p.getByRole('button', { name: 'Pages' }).click();
  await p.getByRole('button', { name: 'Back to notebooks' }).click();
  await expect(p.getByRole('navigation', { name: 'Notebooks' })).toBeVisible();
  await ctx.close();
});

test('closing and reopening the app keeps the notes, without piling up copies in storage', async ({ context }) => {
  // On the phone, every app launch is a fresh tab (the WebView forgets sessionStorage).
  let p = await context.newPage();
  await start(p);
  await newPage(p, 'Survives a restart');
  await p.getByLabel('Page text').click();
  await p.keyboard.type('Still here after reopening.');
  await p.getByRole('button', { name: 'Sync now' }).click();
  await p.waitForTimeout(300);
  await p.close();

  for (let launch = 0; launch < 3; launch++) {
    p = await context.newPage();
    await start(p);
    await pageList(p).getByRole('button', { name: /^Survives a restart(?! options)/ }).click();
    await expect(p.getByLabel('Page text')).toContainText('Still here after reopening.', { timeout: 10_000 });
    // edit something on every launch, like real use
    await p.getByLabel('Page text').click();
    await p.keyboard.press('End');
    await p.keyboard.type(` (launch ${launch + 2})`);
    await p.getByRole('button', { name: 'Sync now' }).click();
    await p.waitForTimeout(300);
    await p.close();
  }

  p = await context.newPage();
  await p.goto('/');
  const copies = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pn-app-cloud:ws.workspace.')).length);
  expect(copies).toBe(1);
  const pageCopies = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pn-app-cloud:pg.')).length);
  expect(pageCopies).toBeLessThanOrEqual(2); // welcome page + this page, one copy each
});

test('phone: the whole everyday flow works on a 390×844 screen', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  let p = await ctx.newPage();
  await p.goto('/');
  await p.getByRole('button', { name: /Start local demo/ }).click();
  const list = pageList(p);
  await expect(list).toBeVisible({ timeout: 30_000 });

  // To the notebook list, make a notebook and a section
  await list.getByRole('button', { name: 'Back to notebooks' }).click();
  const nav = p.getByRole('navigation', { name: 'Notebooks' });
  await nav.getByRole('button', { name: 'New notebook' }).click();
  await p.getByLabel('Notebook name').fill('Groceries');
  await p.keyboard.press('Enter');
  await nav.getByRole('button', { name: 'Groceries options' }).click();
  await p.getByRole('menuitem', { name: 'New section' }).click();
  await p.getByLabel('Section name').fill('This week');
  await p.keyboard.press('Enter');
  await nav.getByRole('button', { name: 'This week', exact: true }).click();

  // A page with a title, a list and bold text
  await expect(list.getByRole('heading', { name: 'This week' })).toBeVisible();
  await newPage(p, 'Saturday shop');
  await p.getByLabel('Page text').click();
  await p.getByRole('button', { name: 'Bullet list' }).click();
  await p.keyboard.type('Milk');
  await p.keyboard.press('Enter');
  await p.getByRole('button', { name: 'Bold' }).click();
  await p.keyboard.type('Coffee');
  await expect(p.getByLabel('Page text').locator('li')).toHaveCount(2);
  await expect(p.getByLabel('Page text').locator('strong')).toHaveText('Coffee');

  // Theme change sticks
  await p.getByRole('button', { name: 'Light theme' }).click();
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light');

  // Back to the list, delete the page, restore it from the trash, then delete it forever
  await p.getByRole('button', { name: 'Pages' }).click();
  await list.getByRole('button', { name: 'Saturday shop options' }).click();
  await p.getByRole('menuitem', { name: 'Delete page' }).click();
  await expect(list.getByText('No pages here yet.')).toBeVisible();
  await list.getByRole('button', { name: 'Back to notebooks' }).click();
  await nav.getByRole('button', { name: /^Trash/ }).click();
  const trash = p.getByRole('region', { name: 'Trash' });
  await trash.getByRole('button', { name: 'Restore' }).click();
  await expect(trash.getByText('Trash is empty')).toBeVisible();
  await trash.getByRole('button', { name: 'Notebooks' }).click();
  await nav.getByRole('button', { name: 'This week', exact: true }).click();
  await expect(list.getByRole('button', { name: /^Saturday shop(?! options)/ })).toBeVisible();

  // Sync now, then close the app and reopen it: notes and theme are still there
  await p.getByRole('button', { name: 'Sync now' }).click();
  await p.waitForTimeout(300);
  await p.close();
  p = await ctx.newPage();
  await p.goto('/');
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'light');
  await p.getByRole('button', { name: /Start local demo/ }).click();
  await expect(pageList(p).getByRole('button', { name: /^Saturday shop(?! options)/ })).toBeVisible({ timeout: 30_000 });
  await pageList(p).getByRole('button', { name: /^Saturday shop(?! options)/ }).click();
  await expect(p.getByLabel('Page text').locator('strong')).toHaveText('Coffee', { timeout: 10_000 });

  // Delete forever removes the page's stored copy too
  await p.getByRole('button', { name: 'Pages' }).click();
  await pageList(p).getByRole('button', { name: 'Saturday shop options' }).click();
  await p.getByRole('menuitem', { name: 'Delete page' }).click();
  await pageList(p).getByRole('button', { name: 'Back to notebooks' }).click();
  await p.getByRole('navigation', { name: 'Notebooks' }).getByRole('button', { name: /^Trash/ }).click();
  const pagesBefore = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pn-app-cloud:pg.')).length);
  await p.getByRole('button', { name: 'Delete Saturday shop forever' }).click();
  await p.getByRole('button', { name: 'Confirm: delete forever' }).click();
  await expect(p.getByText('Trash is empty')).toBeVisible();
  const pagesAfter = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pn-app-cloud:pg.')).length);
  expect(pagesAfter).toBe(pagesBefore - 1);

  // Lock and sign out returns to the start screen
  await p.getByRole('button', { name: 'Lock and sign out' }).click();
  await expect(p.getByRole('button', { name: /Start local demo/ })).toBeVisible();
  await ctx.close();
});
