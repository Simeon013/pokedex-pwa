import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Calculateur de dégâts', () => {
  test('choisir les Pokémon et l’attaque, puis changer le terrain', async ({ page }) => {
    await page.goto('/damage');
    await page.getByRole('region', { name: 'Attaquant' }).getByRole('combobox', { name: 'Choisir un Pokémon' }).fill('dracaufeu');
    await page.getByRole('option', { name: '#0006 Dracaufeu', exact: true }).first().click();
    await page.getByRole('region', { name: 'Défenseur' }).getByRole('combobox', { name: 'Choisir un Pokémon' }).fill('carchacrok');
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

  test('depuis une équipe : ses 4 attaques classées, puis toutes', async ({ page }) => {
    await page.goto('/team?t=6:flamethrower.dragon-claw.air-slash.earthquake:blaze:charcoal&n=Feu');
    await page.getByRole('button', { name: 'Importer' }).click();
    await page.getByRole('link', { name: 'Calculer les dégâts' }).first().click();
    await expect(page).toHaveURL(/a=6.*am=flamethrower\.dragon-claw\.air-slash\.earthquake/);
    await expect(page.getByLabel('Objet tenu').first()).toHaveValue('charcoal');

    await page.getByRole('region', { name: 'Défenseur' }).getByRole('combobox', { name: 'Choisir un Pokémon' }).fill('florizarre');
    await page.getByRole('option', { name: '#0003 Florizarre', exact: true }).click();
    const ranking = page.getByRole('region', { name: 'Ses 4 attaques, de la plus forte à la plus faible' });
    await expect(ranking.getByRole('listitem')).toHaveCount(4);
    // Contre Florizarre (Plante/Poison) : Lance-Flammes ou Lame d'Air en tête, Séisme (Sol, peu efficace) loin derrière.
    await expect(ranking.getByRole('listitem').first()).toContainText(/Lance-Flammes|Lame d’Air/);
    await ranking.getByRole('button', { name: /Séisme/ }).click();
    await expect(page).toHaveURL(/m=earthquake/);
    await page.getByRole('button', { name: 'Toutes ses attaques' }).click();
    await expect(page.getByRole('region', { name: 'Attaques les plus fortes contre Florizarre' }).getByRole('listitem')).toHaveCount(8);

    // Le menu « Depuis mes équipes » propose le même membre.
    await page.getByLabel('Depuis mes équipes').selectOption({ label: 'Dracaufeu' });
    await expect(page).toHaveURL(/am=/);
  });

  test('liens depuis la fiche et depuis une attaque', async ({ page }) => {
    await page.goto('/pokemon/25');
    await expect(page.locator('#shell')).toHaveCount(0);
    await page.getByRole('link', { name: 'Calculer les dégâts' }).click();
    await expect(page).toHaveURL(/\/damage\?a=25$/);
    await expect(page.getByText('Pikachu').first()).toBeVisible();
  });
});
