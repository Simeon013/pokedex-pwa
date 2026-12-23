import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function add(page: Page, query: string) {
  await page.getByRole('combobox', { name: 'Ajouter un Pokémon à l’équipe' }).fill(query);
  await page.getByRole('listbox', { name: 'Suggestions' }).getByRole('option').first().click();
}

test.describe('Équipes', () => {
  test('ajout depuis la fiche, persistance après rechargement', async ({ page }) => {
    await page.goto('/pokemon/25');
    await page.getByRole('button', { name: 'Ajouter à l’équipe' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Ajouté à « Équipe 1 » (1/6).' })).toBeVisible();
    await page.getByRole('link', { name: 'Voir l’équipe' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Équipes' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: 'Pikachu' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 3, name: 'Pikachu' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('Équipe 1');
  });

  test('attaques, analyse, ordre et retrait', async ({ page }) => {
    await page.goto('/team');
    await expect(page.getByText('Votre équipe est vide.')).toBeVisible();
    for (const q of ['Dracaufeu', 'Pikachu', 'Léviator']) await add(page, q);
    const members = page.getByRole('list', { name: /Membres de l’équipe/ });
    await expect(members).toHaveAccessibleName('Membres de l’équipe (3 sur 6)');
    await expect(members.getByRole('heading', { level: 3 })).toHaveText(['Dracaufeu', 'Pikachu', 'Léviator']);

    // Attaques : la 2e n'est disponible qu'une fois la 1re choisie.
    const pika = page.getByRole('group', { name: 'Attaques de Pikachu' });
    const slot1 = pika.getByRole('combobox', { name: 'Attaque 1' });
    await expect(pika.getByRole('combobox', { name: 'Attaque 2' })).toBeDisabled();
    await expect(slot1).toBeEnabled({ timeout: 20_000 });
    await slot1.selectOption({ label: 'Tonnerre' });
    await pika.getByRole('combobox', { name: 'Attaque 2' }).selectOption({ label: 'Surf' });
    await expect(pika.getByRole('combobox', { name: 'Attaque 2' })).toHaveValue('surf');

    // Défense : Dracaufeu (Feu/Vol) subit ×4 contre la Roche.
    const defense = page.getByRole('table', { name: /Multiplicateur de dégâts subis/ });
    const rock = defense.getByRole('row').filter({ has: page.getByRole('rowheader', { name: /Roche/ }) });
    await expect(rock.getByRole('cell').first()).toHaveText('×4');
    // Couverture : Surf (Eau) de Pikachu touche le Feu en super efficace.
    await expect(page.getByRole('listitem').filter({ hasText: /^Feu\s*×2/i })).toContainText('Pikachu');

    // Ordre et retrait.
    await page.getByRole('button', { name: 'Déplacer Léviator avant' }).click();
    await expect(members.getByRole('heading', { level: 3 })).toHaveText(['Dracaufeu', 'Léviator', 'Pikachu']);
    await page.getByRole('button', { name: 'Retirer Dracaufeu de l’équipe' }).click();
    await expect(members.getByRole('heading', { level: 3 })).toHaveText(['Léviator', 'Pikachu']);
    await expect(page.getByRole('group', { name: 'Attaques de Pikachu' }).getByRole('combobox', { name: 'Attaque 1' })).toHaveValue('thunderbolt');
  });

  test('lien de partage puis import', async ({ page }) => {
    await page.goto('/team?t=25:thunderbolt.surf,6,9&n=Kanto');
    await expect(page.getByRole('heading', { name: 'Équipe partagée : Kanto' })).toBeVisible();
    await page.getByRole('button', { name: 'Importer' }).click();
    await expect(page).toHaveURL(/\/team$/);
    await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('Kanto');
    await expect(page.getByRole('heading', { level: 3 })).toHaveText(['Pikachu', 'Dracaufeu', 'Tortank']);
    await expect(page.getByRole('group', { name: 'Attaques de Pikachu' }).getByRole('combobox', { name: 'Attaque 2' })).toHaveValue('surf');

    // Plusieurs équipes : nouvelle, choix, suppression.
    await page.getByRole('button', { name: 'Nouvelle équipe' }).click();
    await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('Équipe 2');
    await page.getByRole('combobox', { name: 'Équipe', exact: true }).selectOption({ label: 'Kanto (3/6)' });
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(3);
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Supprimer' }).click();
    await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('Équipe 2');
    await expect(page.getByRole('combobox', { name: 'Équipe', exact: true })).toHaveCount(0);
  });

  test('talents et objets : choix, effet dans l’analyse, partage', async ({ page }) => {
    // Libégon (Sol/Dragon) et Dracaufeu (Feu/Vol).
    await page.goto('/team?t=330::levitate,6&n=Vol');
    await page.getByRole('button', { name: 'Importer' }).click();
    const abilities = page.getByRole('combobox', { name: 'Talent' });
    await expect(abilities.nth(0)).toHaveValue('levitate');
    // Talent par défaut : premier talent normal.
    await expect(abilities.nth(1)).toHaveValue('blaze');
    await expect(page.getByText('Pris en compte dans l’analyse.')).toHaveCount(1);

    const defense = page.locator('section[aria-labelledby="defense-title"]');
    const groundRow = defense.getByRole('row').filter({ has: page.getByText('Sol', { exact: true }) });
    await expect(groundRow.getByRole('cell').nth(0)).toContainText('×0 (Lévitation)');

    // Baie Charti (anti-Roche) : Dracaufeu passe de ×4 à ×2 contre la Roche.
    await page.getByRole('combobox', { name: 'Objet tenu' }).nth(1).selectOption('charti-berry');
    const rockRow = defense.getByRole('row').filter({ has: page.getByText('Roche', { exact: true }) });
    await expect(rockRow.getByRole('cell').nth(1)).toContainText('×2 (Baie Charti)');
    await expect(page.getByText('Pris en compte dans l’analyse.')).toHaveCount(2);

    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Objet tenu' }).nth(1)).toHaveValue('charti-berry');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Partager' }).click();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(decodeURIComponent(link)).toContain('t=330::levitate,6::blaze:charti-berry');
  });

  for (const scheme of ['dark', 'light'] as const) {
    test(`accessibilité (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/team?t=6:flamethrower,25,130,3,143,150&n=Test');
      await page.getByRole('button', { name: 'Importer' }).click();
      await expect(page.getByRole('heading', { level: 3 })).toHaveCount(6);
      await expect(page.getByRole('group', { name: 'Attaques de Dracaufeu' }).getByRole('combobox', { name: 'Attaque 1' })).toBeEnabled({ timeout: 20_000 });
      await page.waitForTimeout(600);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const summary = violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' → ' + (n.failureSummary ?? '').split('\n')[1]).join(' | ')}`);
      expect(summary, summary.join('\n')).toEqual([]);
    });
  }
});
