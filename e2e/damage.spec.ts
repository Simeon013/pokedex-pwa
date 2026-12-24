import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Calculateur de dégâts', () => {
  test('choisir les Pokémon et l’attaque, puis changer le terrain', async ({ page }) => {
    await page.goto('/damage');
    await page.getByRole('combobox', { name: 'Choisir un Pokémon' }).first().fill('dracaufeu');
    await page.getByRole('option', { name: '#0006 Dracaufeu', exact: true }).first().click();
    await page.getByRole('combobox', { name: 'Choisir un Pokémon' }).fill('carchacrok');
    await page.getByRole('option', { name: /Carchacrok/ }).first().click();
    const move = page.getByLabel('Attaque', { exact: true });
    await expect(move.locator('option', { hasText: 'Lance-Flammes' })).toHaveCount(1);
    await move.selectOption({ label: 'Lance-Flammes · Feu · 90' });

    // Niveau 50, IV 31, EV 0 : 31 à 37 PV sur 183 (vérifié à la main avec la formule des jeux).
    const percent = page.getByTestId('damage-percent');
    await expect(percent).toHaveText('16,9 à 20,2 % des PV');
    await expect(page.getByText('31 à 37 PV sur 183')).toBeVisible();
    await expect(page).toHaveURL(/a=6&d=445&m=flamethrower/);

    await page.getByRole('radio', { name: 'Soleil' }).click();
    await expect(percent).toHaveText('25,7 à 30,6 % des PV');
    expect((await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);

    // Inverser : Carchacrok attaque, l'attaque est à choisir de nouveau.
    await page.getByRole('button', { name: 'Inverser les rôles' }).click();
    await expect(page).toHaveURL(/a=445&d=6/);
    await expect(page.getByText('Choisis un attaquant, un défenseur et une attaque.')).toBeVisible();
  });

  test('immunité : Séisme sur Dracaufeu (type Vol)', async ({ page }) => {
    await page.goto('/damage?a=445&d=6&m=earthquake');
    await expect(page.getByRole('heading', { name: 'Résultat' }).locator('..').getByText('Aucun effet', { exact: true })).toBeVisible();
  });
});
