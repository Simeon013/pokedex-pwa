import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Mode présentation', () => {
  test('ouverture par P, navigation, pause, sortie par Échap', async ({ page }) => {
    await page.goto('/pokemon/6');
    await expect(page.getByRole('heading', { level: 1, name: 'Dracaufeu' })).toBeVisible();
    await page.keyboard.press('p');
    await expect(page).toHaveURL(/\/present\/6$/);
    const dialog = page.getByRole('dialog', { name: 'Mode présentation' });
    await expect(dialog.getByRole('heading', { name: 'Dracaufeu' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Pause' }).click();
    await expect(dialog.getByRole('button', { name: 'Lecture automatique' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(/\/present\/7$/);
    await expect(dialog.getByRole('heading', { name: 'Carapuce' })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(/\/present\/6$/);
    await expect(dialog.getByRole('heading', { name: 'Dracaufeu' })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/pokemon\/6$/);
    await expect(dialog).toHaveCount(0);
  });

  test('lecture automatique : passe au suivant tout seul', async ({ page }) => {
    await page.clock.install();
    await page.goto('/present/1');
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Bulbizarre' })).toBeVisible();
    await page.clock.runFor(8500);
    await expect(page).toHaveURL(/\/present\/2$/);
  });

  test('accessible (axe)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/present/25');
    await expect(page.getByRole('dialog').getByText('Pokémon Souris')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('Préchargement de l’image principale', () => {
  for (const [url, img] of [
    ['/pokemon/6', '[data-sprite-stage] img'],
    ['/', 'section[aria-labelledby="daily-title"] img'],
    ['/pokedex', '[role=listitem] img'],
  ] as const) {
    test(`${url} : l’URL préchargée est bien celle affichée`, async ({ page }) => {
      await page.goto(url);
      const preloads = await page.locator('link[rel=preload][as=image]').evaluateAll((ls) => ls.map((l) => (l as HTMLLinkElement).href));
      expect(preloads.length).toBeGreaterThan(0);
      await expect(page.locator(img).first()).toHaveAttribute('src', preloads[0]!);
    });
  }
});
