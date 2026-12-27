import { expect, test } from '@playwright/test';

test.describe('Pokédex régionaux', () => {
  test('choisir Paldea : ordre et numéros régionaux, filtres conservés', async ({ page }) => {
    await page.goto('/pokedex');
    await expect(page.locator('#shell')).toHaveCount(0);
    await page.getByLabel('Pokédex affiché').selectOption('paldea');
    await expect(page.locator('h2[aria-live]')).toHaveText('400 Pokémon · Écarlate et Violet');
    const grid = page.getByRole('list', { name: 'Liste des Pokémon' });
    await expect(grid.getByRole('listitem').first()).toContainText('#001');
    await expect(grid.getByRole('listitem').first()).toContainText('Poussacha');

    // Un filtre de type s'applique dans le Pokédex choisi ; « Réinitialiser » garde le Pokédex.
    await page.getByRole('group', { name: 'Types' }).getByRole('button', { name: 'Feu' }).click();
    await expect(grid.getByRole('listitem').first()).toContainText('Chochodile');
    await expect(page.getByLabel('Pokédex affiché')).toHaveValue('paldea');

    await page.getByLabel('Pokédex affiché').selectOption('');
    await expect(grid.getByRole('listitem').first()).toContainText('#0004');
  });

  test('lien direct ?dex= et forme régionale (Alola)', async ({ page }) => {
    await page.goto('/pokedex?dex=updated-alola');
    await expect(page.locator('#shell')).toHaveCount(0);
    await expect(page.locator('h2[aria-live]')).toHaveText('403 Pokémon · Ultra-Soleil et Ultra-Lune');
    const grid = page.getByRole('list', { name: 'Liste des Pokémon' });
    await expect(grid.getByRole('listitem').first()).toContainText('Brindibou');
  });
});

test('fiche : numéros régionaux, lien vers le Pokédex', async ({ page }) => {
  await page.goto('/pokemon/25');
  await expect(page.locator('#shell')).toHaveCount(0);
  const kanto = page.getByRole('link', { name: 'Kanto #025 (Rouge, Bleu et Jaune)' });
  await expect(kanto).toBeVisible();
  await expect(page.getByRole('link', { name: /^Paldea #\d{3}/ })).toBeVisible();
  await kanto.click();
  await expect(page.locator('h2[aria-live]')).toHaveText('151 Pokémon · Rouge, Bleu et Jaune');
  await expect(page.getByRole('list', { name: 'Liste des Pokémon' }).getByRole('listitem').first()).toContainText('#001');
});
