import { expect, test } from '@playwright/test';

test.describe('Sprites et mode shiny', () => {
  test('bascule shiny (touche S), persistance et liste en shiny', async ({ page }) => {
    await page.goto('/pokemon/25');
    await expect(page.locator('#shell')).toHaveCount(0);
    const stage = page.locator('[data-sprite-stage] div:not([data-exiting]) > img');
    await expect(stage).toHaveAttribute('src', /official-artwork\/25\.png$/);
    await page.locator('#stats').waitFor();
    await page.keyboard.press('s');
    await expect(stage).toHaveAttribute('src', /official-artwork\/shiny\/25\.png$/);
    await expect(page.getByRole('button', { name: 'Mode shiny (chromatique)' })).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator('#shell')).toHaveCount(0);
    await expect(page.locator('[data-sprite-stage] div:not([data-exiting]) > img')).toHaveAttribute('src', /shiny\/25\.png$/);
    await page.goto('/pokedex');
    await expect(page.getByRole('link', { name: 'Voir la fiche de Bulbizarre' })).toBeVisible();
    await expect(page.locator('[role=listitem] img').first()).toHaveAttribute('src', /shiny\/1\.png$/);
    await page.getByRole('button', { name: 'Mode shiny (chromatique)' }).click();
    await expect(page.locator('[role=listitem] img').first()).toHaveAttribute('src', /artwork\/1\.png$/);
  });

  test('vues animée, dos et femelle', async ({ page }) => {
    await page.goto('/pokemon/25');
    await page.locator('#stats').waitFor();
    await page.getByRole('button', { name: 'Animé', exact: true }).click();
    const stage = page.locator('[data-sprite-stage] div:not([data-exiting]) > img');
    await expect(stage).toHaveAttribute('src', /showdown\/25\.gif$/);
    await page.getByRole('button', { name: 'Dos', exact: true }).click();
    await expect(stage).toHaveAttribute('src', /showdown\/back\/25\.gif$/);
    await page.getByRole('button', { name: '♀ Femelle' }).click();
    await expect(stage).toHaveAttribute('src', /showdown\/back\/female\/25\.gif$/);
    await page.getByRole('button', { name: 'Pixel', exact: true }).click();
    await expect(stage).toHaveAttribute('src', /pokemon\/back\/female\/25\.png$/);
  });

  test('le sprite de la carte vole jusqu’à la fiche', async ({ page }) => {
    await page.goto('/pokedex');
    await expect(page.locator('#shell')).toHaveCount(0);
    const link = page.getByRole('link', { name: 'Voir la fiche de Bulbizarre' });
    await link.waitFor();
    const img = page.locator('[role=listitem]').first().locator('img');
    // L'image de la carte doit être chargée pour avoir sa taille réelle.
    await expect.poll(async () => (await img.boundingBox())?.width ?? 0).toBeGreaterThan(50);
    const card = await img.boundingBox();
    await page.evaluate(() => {
      (window as unknown as { __xs: number[] }).__xs = [];
      const t0 = performance.now();
      const tick = () => {
        const el = document.querySelector('[data-sprite-stage]');
        // Image d'arrivée cachée le temps de mesurer sa place : ces images-là ne comptent pas.
        if (el && getComputedStyle(el).visibility !== 'hidden') (window as unknown as { __xs: number[] }).__xs.push(el.getBoundingClientRect().width);
        if (performance.now() - t0 < 1200) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await link.click();
    await page.waitForTimeout(1300);
    const widths = await page.evaluate(() => (window as unknown as { __xs: number[] }).__xs);
    const final = widths.at(-1) ?? 0;
    // Le sprite démarre à la taille de la carte puis grandit progressivement.
    expect(widths[0]).toBeLessThan(final * 0.8);
    expect(Math.abs((widths[0] ?? 0) - (card?.width ?? 0))).toBeLessThan(60);
    expect(widths.filter((w) => w > (widths[0] ?? 0) + 5 && w < final - 5).length).toBeGreaterThan(3);
  });
});
