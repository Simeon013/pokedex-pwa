import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Attaques', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/pokemon/25');
    await page.locator('#moves').scrollIntoViewIfNeeded();
    await expect(page.locator('#moves table')).toBeVisible({ timeout: 20_000 });
  });

  test('jeu, onglets, tri et description', async ({ page }) => {
    const moves = page.locator('#moves');
    const rows = moves.locator('tbody > tr');

    // Par défaut : le jeu le plus récent avec des attaques par niveau, onglet « Niveau ».
    await expect(moves.getByRole('button', { name: /^Niveau/, pressed: true })).toBeVisible();
    await expect(moves.getByRole('button', { name: 'Éclair', exact: false }).first()).toBeVisible();

    // Jeu plus ancien : Rouge / Bleu, Pikachu y apprend Éclair et Fatal-Foudre par niveau.
    await moves.getByRole('combobox', { name: 'Jeu' }).selectOption({ label: 'Rouge / Bleu' });
    await expect(moves.getByRole('button', { name: /Fatal-Foudre/ })).toBeVisible();

    // Onglet CT : la colonne Niveau disparaît, le tri passe par nom.
    await moves.getByRole('button', { name: /^CT/ }).click();
    await expect(moves.getByRole('button', { name: /^CT/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(moves.getByRole('columnheader', { name: /Niveau/ })).toHaveCount(0);
    await expect(moves.getByRole('columnheader', { name: /Attaque/ })).toHaveAttribute('aria-sort', 'ascending');

    // Tri par puissance : décroissant d'abord, la plus forte en tête.
    await moves.getByRole('button', { name: 'Puissance' }).click();
    await expect(moves.getByRole('columnheader', { name: /Puissance/ })).toHaveAttribute('aria-sort', 'descending');
    const powers = (await rows.locator('td:nth-child(4)').allInnerTexts()).map((p) => Number(p.replace(/\D/g, ''))).filter((n) => n > 0);
    expect(powers.length).toBeGreaterThan(3);
    expect(powers).toEqual([...powers].sort((a, b) => b - a));

    // Description dépliable.
    const first = rows.first().getByRole('button');
    await first.click();
    await expect(first).toHaveAttribute('aria-expanded', 'true');
    await expect(rows.nth(1)).toContainText(/\w{4,}/);
    await first.click();
    await expect(first).toHaveAttribute('aria-expanded', 'false');
  });

  test('le jeu choisi est gardé d’une fiche à l’autre', async ({ page }) => {
    const moves = page.locator('#moves');
    await moves.getByRole('combobox', { name: 'Jeu' }).selectOption({ label: 'Rouge / Bleu' });
    await page.getByRole('link', { name: /Pokémon suivant/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Raichu' })).toBeVisible();
    await expect(page.locator('#moves').getByRole('combobox', { name: 'Jeu' })).toHaveValue('red-blue', { timeout: 20_000 });
  });

  for (const scheme of ['dark', 'light'] as const) {
    test(`accessibilité (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.locator('#moves tbody button').first().click();
      await page.waitForTimeout(500);
      const { violations } = await new AxeBuilder({ page }).include('#moves').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const summary = violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
      expect(summary, summary.join('\n')).toEqual([]);
    });
  }
});
