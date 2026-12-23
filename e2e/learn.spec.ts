import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Recherche inversée', () => {
  test('attaque et talent depuis le panneau de filtres', async ({ page }) => {
    await page.goto('/pokedex');
    await expect(page.locator('#shell')).toHaveCount(0);
    await page.getByRole('button', { name: /Filtres/ }).first().click();
    const move = page.getByRole('combobox', { name: 'Apprend l’attaque' });
    await move.fill('seis');
    await expect(page.getByRole('option', { name: /Séisme/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Retirer « Séisme »' })).toBeVisible();
    await page.getByRole('combobox', { name: 'Peut avoir le talent' }).fill('lévitation');
    await page.getByRole('option', { name: 'Lévitation' }).click();
    expect((await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
    await page.keyboard.press('Escape');

    const grid = page.getByRole('list', { name: 'Liste des Pokémon' });
    await expect(page.getByText('Apprend : Séisme')).toBeVisible();
    await expect(page.getByText('Talent : Lévitation')).toBeVisible();
    await expect(page.locator('h2[aria-live]')).toHaveText(/^\d+ Pokémon$/);
    await expect(grid.getByRole('link', { name: /Libégon/ })).toBeVisible();
    await expect(grid.getByRole('link', { name: /Pikachu/ })).toHaveCount(0);

    // Retirer le talent : plus de résultats (tous ceux qui apprennent Séisme).
    const withBoth = Number((await page.locator('h2[aria-live]').innerText()).match(/\d+/)![0]);
    await page.getByRole('button', { name: 'Retirer « Talent : Lévitation »' }).click();
    await expect.poll(async () => Number((await page.locator('h2[aria-live]').innerText()).replace(/\D/g, ''))).toBeGreaterThan(withBoth);
  });

  test('« Qui d’autre a … ? » depuis une fiche', async ({ page }) => {
    await page.goto('/pokemon/94');
    await expect(page.locator('#shell')).toHaveCount(0);
    await page.getByRole('link', { name: 'Qui d’autre a Corps Maudit ?' }).click();
    await expect(page).toHaveURL(/\/pokedex$/);
    await expect(page.getByText('Talent : Corps Maudit')).toBeVisible();
    const grid = page.getByRole('list', { name: 'Liste des Pokémon' });
    await expect(grid.getByRole('link', { name: /Ectoplasma/ }).first()).toBeVisible();
    await expect(grid.getByRole('link', { name: /Bulbizarre/ })).toHaveCount(0);
  });
});
