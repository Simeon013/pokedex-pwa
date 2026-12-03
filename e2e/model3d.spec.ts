import { expect, test } from '@playwright/test';

// La 3D est masquée (FEATURE_3D = false) : on vérifie seulement qu'elle n'est pas proposée.
test('la vue 3D n’est pas proposée', async ({ page }) => {
  await page.goto('/pokemon/25');
  await expect(page.getByRole('button', { name: 'Officiel' })).toBeVisible();
  await expect(page.getByRole('button', { name: '3D', exact: true })).toHaveCount(0);
});


test.describe.skip('Modèle 3D procédural', () => {
  test('génère le modèle, bascule en voxels, puis le relit depuis le cache', async ({ page }) => {
    await page.goto('/pokemon/25');
    await expect(page.getByRole('heading', { level: 1, name: 'Pikachu' })).toBeVisible();
    await page.getByRole('button', { name: '3D', exact: true }).click();
    const scene = page.locator('[data-model-3d]');
    // Sur un appareil trop lent, le repli 2D est un comportement attendu.
    const fallback = page.getByText('Appareil trop lent pour la 3D');
    await expect(scene.and(page.locator('[data-model-3d=ready]')).or(fallback)).toBeVisible({ timeout: 30_000 });
    test.skip(await fallback.isVisible(), 'Repli 2D sur cette machine');
    await expect(scene).toHaveAttribute('role', 'img');
    await expect(scene.locator('canvas')).toBeVisible();

    await page.getByRole('button', { name: 'Voxels' }).click();
    await expect(page.locator('[data-model-3d=ready]')).toBeVisible({ timeout: 30_000 });

    // La vue 3D est conservée et le modèle vient du cache IndexedDB.
    const cached = await page.evaluate(async () => {
      const req = indexedDB.open('pokedex');
      const dbi: IDBDatabase = await new Promise((r) => (req.onsuccess = () => r(req.result)));
      const tx = dbi.transaction('geometry').objectStore('geometry').getAllKeys();
      return new Promise<string[]>((r) => (tx.onsuccess = () => r(tx.result as string[])));
    });
    expect(cached.some((k) => k.includes('|25|normal|relief|'))).toBe(true);
    expect(cached.some((k) => k.includes('|25|normal|voxel|'))).toBe(true);
  });

  test('le glissement sur la scène 3D ne change pas de Pokémon', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'geste tactile');
    await page.goto('/pokemon/25');
    await page.getByRole('button', { name: '3D', exact: true }).click();
    const scene = page.locator('[data-model-3d]');
    await expect(scene).toBeVisible({ timeout: 30_000 });
    await scene.evaluate((el) => {
      const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 200 });
      el.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(300)], changedTouches: [touch(300)], bubbles: true }));
      el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(60)], bubbles: true }));
    });
    await page.waitForTimeout(400);
    await expect(page).toHaveURL(/\/pokemon\/25$/);
  });
});
