import { expect, test } from '@playwright/test';

/** Retient le JavaScript de l'app : seul l'instantané pré-rendu peut s'afficher. */
async function holdAppScripts(page: import('@playwright/test').Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(/\/assets\/.*\.js$/, async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

test.describe('Instantané pré-rendu', () => {
  test.use({ serviceWorkers: 'block' });

  test('fiche : affichée avant le JavaScript, au bon numéro, puis remplacée par l’app', async ({ page }) => {
    const release = await holdAppScripts(page);
    await page.goto('/pokemon/25', { waitUntil: 'commit' });
    const shell = page.locator('#shell');
    await expect(shell).toContainText('#0025');
    await expect(shell).toContainText('Retour à la liste');
    await expect(shell.locator('img').first()).toHaveAttribute('src', /official-artwork\/25\.png$/);
    await expect(shell.locator('a[href*="compare?ids=25"]')).toHaveCount(1);
    await expect(page.locator('#root')).toBeHidden();

    release();
    await expect(page.getByRole('heading', { level: 1, name: 'Pikachu' })).toBeVisible();
    await expect(shell).toHaveCount(0);
    await expect(page.locator('#root')).toBeVisible();
  });

  test('accueil et liste : instantané immédiat', async ({ page }) => {
    const release = await holdAppScripts(page);
    await page.goto('/pokedex', { waitUntil: 'commit' });
    await expect(page.locator('#shell')).toContainText('Bulbizarre');
    release();
    await expect(page.locator('#shell')).toHaveCount(0);

    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('#shell')).toContainText('Pokémon du jour');
  });

  test('pas d’instantané en anglais (l’app afficherait autre chose)', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('pokedex:lang', 'en'));
    const release = await holdAppScripts(page);
    await page.goto('/pokemon/25', { waitUntil: 'commit' });
    // Analyse du HTML terminée (scripts en ligne exécutés), le JavaScript de l'app toujours retenu.
    await page.waitForFunction(() => document.readyState !== 'loading');
    await expect(page.locator('#shell')).toBeEmpty();
    release();
  });
});
