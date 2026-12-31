import { expect, test } from '@playwright/test';

// Two tabs in one browser profile = two "devices" for the zero-setup local demo.
test('two tabs sync instantly, encrypted, and fall back to the cloud copy', async ({ context }) => {
  const laptop = await context.newPage();
  const phone = await context.newPage();
  for (const p of [laptop, phone]) {
    await p.goto('/?spike');
    await p.getByRole('button', { name: 'Start local demo' }).click();
    await expect(p.getByLabel('Note text')).toBeVisible({ timeout: 30_000 });
  }
  const laptopEditor = laptop.getByLabel('Note text');
  const phoneEditor = phone.getByLabel('Note text');

  // Live channel: laptop → phone
  await laptopEditor.click();
  await laptop.keyboard.type('Buy milk from the laptop');
  await expect(phoneEditor).toContainText('Buy milk from the laptop', { timeout: 2_000 });
  await expect(phone.getByText(/^\d+ ms$/)).toBeVisible();

  // Live channel: phone → laptop
  await phoneEditor.click();
  await phone.keyboard.press('End');
  await phone.keyboard.type(' and bread');
  await expect(laptopEditor).toContainText('Buy milk from the laptop and bread', { timeout: 2_000 });

  // What leaves the device is ciphertext, not the note text
  const shown = await laptop.locator('code').last().textContent();
  expect(shown).not.toContain('milk');

  // Live channel off on both: the change travels through the cloud copy instead
  for (const p of [laptop, phone]) await p.getByRole('button', { name: /Turn live channel off/ }).click();
  await expect(phone.getByText('Live off · Drive fallback')).toBeVisible();
  await laptopEditor.click();
  await laptop.keyboard.press('End');
  await laptop.keyboard.type(' (sent while live was off)');
  await laptop.getByRole('button', { name: 'Sync now' }).click();
  await expect(phoneEditor).toContainText('(sent while live was off)', { timeout: 8_000 });
});

test('a new tab restores the note from the encrypted cloud copy', async ({ context }) => {
  const first = await context.newPage();
  await first.goto('/?spike');
  await first.getByRole('button', { name: 'Start local demo' }).click();
  await first.getByLabel('Note text').click();
  await first.keyboard.type('Restored after reinstall');
  await first.getByRole('button', { name: 'Sync now' }).click();
  await first.close();

  const fresh = await context.newPage();
  await fresh.goto('/?spike');
  await fresh.getByRole('button', { name: 'Start local demo' }).click();
  await expect(fresh.getByLabel('Note text')).toContainText('Restored after reinstall', { timeout: 30_000 });
});
