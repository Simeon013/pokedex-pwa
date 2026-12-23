import { expect, test } from '@playwright/test';

test.describe('Fiche détaillée', () => {
  test('affiche toutes les sections de Dracaufeu', async ({ page }) => {
    await page.goto('/pokemon/6');
    await expect(page.getByRole('heading', { level: 1, name: 'Dracaufeu' })).toBeVisible();
    await expect(page.getByText('Pokémon Flamme')).toBeVisible();
    const stats = page.locator('#stats');
    await expect(stats.getByRole('row', { name: /Attaque Spé\./ })).toContainText('109');
    await expect(stats).toContainText('534');
    const matchups = page.locator('#matchups');
    await expect(matchups.getByRole('listitem').filter({ hasText: 'Roche' })).toContainText('×4');
    await expect(page.locator('#abilities')).toContainText('Talent caché');
    await expect(page.locator('#info')).toContainText('1,7');
    await expect(page.locator('#evolution').getByRole('link', { name: /Salamèche/ })).toBeVisible();
    await expect(page.locator('#evolution')).toContainText('Niveau 36');
    await expect(page.locator('#forms').getByRole('link')).toHaveCount(4);
    await expect(page.locator('#entries blockquote')).not.toBeEmpty();
  });

  test('évolutions ramifiées d’Évoli avec conditions', async ({ page }) => {
    await page.goto('/pokemon/133');
    await expect(page.locator('#shell')).toHaveCount(0);
    const evo = page.locator('#evolution');
    await evo.scrollIntoViewIfNeeded();
    await expect(evo.getByRole('link')).toHaveCount(9);
    await expect(evo).toContainText('Bonheur ≥ 160');
    await expect(evo).toContainText('La nuit');
  });

  test('navigation au clavier entre Pokémon', async ({ page }) => {
    // Attend la fin de la transition de page (une seule fiche montée).
    const settled = () => expect(page.locator('article')).toHaveCount(1);
    await page.goto('/pokemon/25');
    await expect(page.getByRole('heading', { level: 1, name: 'Pikachu' })).toBeVisible();
    const h1 = (name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(/\/pokemon\/26$/);
    await h1('Raichu');
    await settled();
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(/\/pokemon\/25$/);
    await h1('Pikachu');
    await settled();
    // Une seule pression = un seul Pokémon (la fiche sortante ne réagit plus).
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(/\/pokemon\/24$/);
    await settled();
    await expect(page).toHaveURL(/\/pokemon\/24$/);
  });

  test('bouton du cri présent et utilisable', async ({ page }) => {
    await page.goto('/pokemon/25');
    const play = page.getByRole('button', { name: 'Écouter le cri de Pikachu' });
    await expect(play).toBeVisible();
    await play.click();
    await expect(page.getByRole('button', { name: /Arrêter|Écouter le cri/ })).toBeVisible();
  });

  test('numéro inexistant : page 404', async ({ page }) => {
    await page.goto('/pokemon/99999');
    await expect(page.getByRole('heading', { name: 'Page introuvable' })).toBeVisible();
    await expect(page).toHaveTitle('Page introuvable – Pokédex');
  });

  test('évolutions : formes régionales, icônes, clic vers la fiche', async ({ page }) => {
    await page.goto('/pokemon/25');
    await expect(page.locator('#shell')).toHaveCount(0);
    const evo = page.locator('#evolution');
    await expect(evo.getByRole('button', { name: 'Alola' })).toBeAttached();
    const alola = evo.getByRole('button', { name: 'Alola' });
    await expect(evo.getByRole('button', { name: 'Habituelles' })).toHaveAttribute('aria-pressed', 'true');
    await expect(evo.getByRole('link', { name: /^#0026\s*Raichu\b/ })).toHaveAttribute('href', /\/pokemon\/26$/);
    await alola.click();
    await expect(alola).toHaveAttribute('aria-pressed', 'true');
    const alolan = evo.getByRole('link', { name: /Raichu d’Alola/ });
    await expect(alolan).toHaveAttribute('href', /\/pokemon\/10100$/);
    // Objet : image de la Pierre Foudre dans la condition.
    await expect(evo.locator('img[src*="items/thunder-stone.png"]')).toHaveCount(1);
    await alolan.click();
    await expect(page).toHaveURL(/\/pokemon\/10100$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Raichu d’Alola' })).toBeVisible();
    // Sur la fiche d'une forme d'Alola, l'arbre montre d'emblée les formes d'Alola.
    await expect(page.locator('#evolution').getByRole('button', { name: 'Alola' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#evolution').getByRole('link', { name: /Raichu d’Alola/ })).toHaveAttribute('aria-current', 'page');
  });

  test('titre de l’onglet propre à chaque page', async ({ page }) => {
    await page.goto('/pokemon/10034');
    await expect(page).toHaveTitle('Méga-Dracaufeu X – Pokédex');
    await page.goto('/team');
    await expect(page).toHaveTitle('Équipes – Pokédex');
    await page.goto('/');
    await expect(page).toHaveTitle('Pokédex');
  });

  test('retour à la liste en gardant la recherche, même après plusieurs fiches', async ({ page }) => {
    const settled = () => expect(page.locator('article')).toHaveCount(1);
    await page.goto('/pokedex');
    const search = page.getByRole('combobox', { name: 'Rechercher un Pokémon' });
    await search.fill('pika');
    await page.keyboard.press('Tab');
    await page.locator('main').getByRole('link', { name: /Pikachu/ }).first().click();
    await expect(page).toHaveURL(/\/pokemon\/25$/);
    await settled();
    await expect(page.getByRole('heading', { level: 1, name: 'Pikachu' })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(/\/pokemon\/26$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Raichu' })).toBeVisible();
    await settled();
    await page.getByRole('button', { name: 'Retour à la liste' }).click();
    await expect(page).toHaveURL(/\/pokedex$/);
    await expect(search).toHaveValue('pika');
    await expect(page.locator('main').getByRole('link', { name: /Pikachu/ }).first()).toBeVisible();
  });

  test('retour à la liste depuis un lien direct, avec Échap', async ({ page }) => {
    await page.goto('/pokemon/4');
    await expect(page.getByRole('heading', { level: 1, name: 'Salamèche' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/pokedex$/);
  });
});

test('balayage tactile vers le Pokémon suivant', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto('/pokemon/1');
  await expect(page.getByRole('heading', { level: 1, name: 'Bulbizarre' })).toBeVisible();
  await page.locator('article').evaluate((el) => {
    const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 });
    el.dispatchEvent(new TouchEvent('touchstart', { touches: [touch(300)], changedTouches: [touch(300)], bubbles: true }));
    el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [touch(120)], bubbles: true }));
  });
  await expect(page).toHaveURL(/\/pokemon\/2$/);
  await context.close();
});
