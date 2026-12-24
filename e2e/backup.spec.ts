import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('sauvegarde : export, effacement, restauration', async ({ page, browser }, info) => {
  await page.goto('/pokemon/25');
  await expect(page.locator('#shell')).toHaveCount(0);
  const caught = page.getByRole('button', { name: 'Capturé', exact: true });
  await caught.click();
  await expect(caught).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exporter mes données' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^pokedex-sauvegarde-\d{4}-\d\d-\d\d\.json$/);
  const path = info.outputPath('sauvegarde.json');
  await file.saveAs(path);
  const json = JSON.parse(await readFile(path, 'utf8'));
  expect(json.stores.collection.state.caught).toEqual([25]);

  // Autre appareil (contexte vierge) : restauration.
  const otherCtx = await browser.newContext({ locale: 'fr-FR' });
  const other = await otherCtx.newPage();
  await other.goto(page.url());
  await other.getByLabel('Restaurer depuis un fichier').setInputFiles(path);
  await expect(other.getByRole('alertdialog')).toContainText('capturés 1');
  expect((await new AxeBuilder({ page: other }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await other.getByRole('button', { name: 'Remplacer mes données' }).click();
  await expect(other.getByRole('status').filter({ hasText: 'Données restaurées.' })).toBeVisible();
  await other.goto(page.url().replace('/settings', '/pokemon/25'));
  await expect(other.getByRole('button', { name: 'Capturé', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // Fichier qui n'est pas une sauvegarde : refusé, rien n'est remplacé.
  await other.goto(page.url());
  await other.getByLabel('Restaurer depuis un fichier').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(other.getByText('Ce fichier n’est pas une sauvegarde du Pokédex.')).toBeVisible();
  await expect(other.getByRole('alertdialog')).toHaveCount(0);
  await otherCtx.close();
});
