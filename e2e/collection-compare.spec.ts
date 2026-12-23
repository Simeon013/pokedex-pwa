import { expect, test } from '@playwright/test';

test.describe('Accueil, collection, comparateur, réglages', () => {
  test('accueil : Pokémon du jour et raccourcis', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#shell')).toHaveCount(0);
    await expect(page.getByText('Pokémon du jour')).toBeVisible();
    await expect(page.locator('#daily-title')).not.toBeEmpty();
    await page.getByRole('link', { name: 'Voir la fiche' }).click();
    await expect(page).toHaveURL(/\/pokemon\/\d+$/);
  });

  test('marquer un Pokémon, le retrouver dans la collection, export', async ({ page }) => {
    await page.goto('/pokemon/25');
    await expect(page.getByRole('heading', { level: 1, name: 'Pikachu' })).toBeVisible();
    const caught = page.getByRole('button', { name: 'Capturé', exact: true });
    await caught.click();
    await expect(caught).toHaveAttribute('aria-pressed', 'true');
    // Capturé ⇒ vu.
    await expect(page.getByRole('button', { name: 'Vu', exact: true })).toHaveAttribute('aria-pressed', 'true');

    await page.goto('/collection');
    await expect(page.getByRole('heading', { level: 1, name: 'Ma collection' })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Capturés : 1 sur 1025$/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Kanto : 1 sur 151$/ })).toBeVisible();
    await page.getByRole('tab', { name: /Capturés/ }).click();
    await expect(page.getByRole('tabpanel').getByRole('link', { name: 'Voir la fiche de Pikachu' })).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Exporter/ }).click();
    const file = await download;
    const json = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
    expect(json.caught).toContain(25);
  });

  test('comparateur : URL partageable, ajout par recherche, meilleure valeur', async ({ page }) => {
    await page.goto('/pokemon/6');
    await page.locator('main').getByRole('link', { name: 'Comparer', exact: true }).click();
    await expect(page).toHaveURL(/\/compare\?ids=6$/);
    const add = page.getByRole('combobox', { name: 'Ajouter un Pokémon à la comparaison' });
    await add.fill('tortank');
    await page.getByRole('option', { name: /#0009\s*Tortank$/ }).click();
    await expect(page).toHaveURL(/ids=6%2C9$|ids=6,9$/);
    await expect(page.getByRole('img', { name: /Radar des statistiques de base : Dracaufeu, Tortank/ })).toBeVisible();
    const def = page.getByRole('row', { name: /^Défense\s/ }).filter({ hasNotText: 'Spé' });
    await expect(def).toContainText('100 (meilleure valeur)');
    await page.getByRole('button', { name: 'Retirer Dracaufeu de la comparaison' }).click();
    await expect(page).toHaveURL(/ids=9$/);
  });

  test('réglages : thème clair appliqué', async ({ page }) => {
    await page.goto('/settings');
    await page.getByText('Clair', { exact: true }).click();
    await expect(page.locator('html')).toHaveClass(/light/);
  });

  test('PWA : manifeste et service worker', async ({ page }) => {
    await page.goto('/');
    const href = await page.locator('link[rel=manifest]').getAttribute('href');
    expect(href).toBeTruthy();
    const manifest = await (await page.request.get(href!)).json();
    expect(manifest.name).toBe('Pokédex');
    expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), { timeout: 15_000 }).toBe(true);
  });
});

test('hors ligne : l’application et la liste s’ouvrent sans réseau après une visite', async ({ page, context }) => {
  await page.goto('/pokedex');
  await expect(page.locator('#shell')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Voir la fiche de Bulbizarre' })).toBeVisible();
  // Attend que le service worker contrôle la page (précache terminé).
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await context.setOffline(true);
  await page.goto('/collection');
  await expect(page.getByRole('heading', { level: 1, name: 'Ma collection' })).toBeVisible();
  await page.goto('/pokedex');
  await expect(page.locator('#shell')).toHaveCount(0);
  await expect(page.getByText(/^1\s?025 Pokémon$/)).toBeVisible();
  await expect(page.getByText('Hors ligne')).toBeVisible();
  await context.setOffline(false);
});

test('navigation mobile par la barre d’onglets', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'barre d’onglets mobile');
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Comparer' }).click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Comparateur' })).toBeVisible();
});
