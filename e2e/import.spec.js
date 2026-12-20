// Importing a sign-up list: availability is read, the organizer gets the invitation list, and an imported
// volunteer checks their details from their personal link without an account.
import { test, expect } from '@playwright/test';
import { makeEvent } from './helpers.js';

test('import a list, read availability, download invitations, and the volunteer confirms', async ({ page, browser }) => {
  const ev = await makeEvent(page);
  await page.goto(`/e/${ev.id}/volunteers`);
  await page.getByText('Invite').click();
  await page.getByRole('button', { name: 'Import a list' }).click();
  const csv = 'Nume complet,Email,Telefon,Disponibilitate\nAna Pop,ana.e2e@example.test,+373 69 000 001,toată ziua\nDan Rusu,dan.e2e@example.test,,depinde\n';
  await page.getByLabel('CSV file').setInputFiles({ name: 'voluntari.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('When they can help: 1 read, 1 needs a look.')).toBeVisible();
  await dialog.getByText('See what was understood').isVisible();
  await expect(dialog.getByText('“depinde”')).toBeVisible();
  await dialog.getByRole('button', { name: 'Import 2 volunteers' }).click();

  const done = page.getByRole('dialog');
  await expect(done.getByRole('heading', { name: '2 volunteers imported' })).toBeVisible();
  const download = page.waitForEvent('download');
  await done.getByRole('button', { name: 'Download invitation list' }).click();
  const file = await download;
  const text = await (await file.createReadStream()).toArray().then(c => Buffer.concat(c).toString());
  expect(text).toContain('Ana Pop,ana.e2e@example.test');
  expect(text).toMatch(/https:\/\/wa\.me\/37369000001\?text=/);
  await done.getByRole('button', { name: 'Close' }).click();
  // In the list, the person whose times could not be read is marked, and has a filter of their own.
  await expect(page.getByRole('row', { name: /Dan Rusu/ }).getByText('Needs a look')).toBeVisible();
  await expect(page.getByRole('row', { name: /Ana Pop/ }).getByText('Times read')).toBeVisible();
  await expect(page.getByRole('rowheader', { name: /Clear times/ })).toBeVisible();
  await expect(page.locator('tbody tr').nth(1)).toContainText('Ana Pop');   // the good ones first
  await expect(page.locator('tbody tr').last()).toContainText('Dan Rusu');  // needs a look at the bottom
  await page.getByRole('button', { name: /Needs a look/ }).click();
  await expect(page.getByRole('row', { name: /Ana Pop/ })).toBeHidden();

  // Ana opens her link: no account, no password.
  const ana = (await ev.state()).people.find(p => p.email === 'ana.e2e@example.test');
  expect(ana.availStatus, JSON.stringify(ana)).toBe('ok');
  const phone = await (await browser.newContext()).newPage();
  await phone.goto(`/pass/${ana.token}`);
  await expect(phone.getByRole('heading', { name: 'Please check your details' })).toBeVisible();
  await expect(phone.getByText('You wrote: “toată ziua”. This is what we understood:')).toBeVisible();
  await phone.getByRole('button', { name: "That's right" }).click();
  await expect(phone.getByText('Please agree')).toBeHidden(); // the browser asks for the box first
  await phone.getByLabel(/may use my name/).check();
  await phone.getByRole('button', { name: "That's right" }).click();
  await expect(phone.getByRole('heading', { name: 'Thank you, your details are confirmed' })).toBeVisible();
  expect((await ev.state()).people.find(p => p.id === ana.id).availStatus).toBe('confirmed');
});
