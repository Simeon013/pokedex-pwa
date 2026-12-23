import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/** Numéro du Pokémon mystère, lu dans l'URL de son image (le test « triche »). */
async function mysteryId(page: Page): Promise<number> {
  const src = await page.getByRole('img', { name: 'Silhouette du Pokémon mystère' }).getAttribute('src');
  return Number(/\/(\d+)\.png/.exec(src ?? '')![1]);
}

test.describe('Quiz', () => {
  test('choix multiple : partie complète au clavier, record enregistré', async ({ page }) => {
    const index = await (await page.request.get('/data/index.json')).json();
    const nameOf = (id: number) => index.entries.find((e: { id: number }) => e.id === id).names.fr as string;
    await page.goto('/quiz');
    await page.getByRole('button', { name: 'Commencer' }).click();
    for (let i = 1; i <= 10; i++) {
      await expect(page.getByRole('heading', { level: 2, name: `Question ${i} sur 10` })).toBeVisible();
      await expect(page.getByRole('group', { name: 'Propositions' }).getByRole('button')).toHaveCount(4);
      if (i === 1) {
        // Première question juste (score > 0, donc record) : touche de la bonne proposition.
        const options = await page.getByRole('group', { name: 'Propositions' }).getByRole('button').allInnerTexts();
        const target = nameOf(await mysteryId(page));
        await page.keyboard.press(String(options.findIndex((o) => o.includes(target)) + 1));
      } else await page.keyboard.press('1');
      await expect(page.getByRole('status').filter({ hasText: /Bravo|Raté/ })).toBeVisible();
      // Révélé : l'image porte le nom du Pokémon, le focus est sur « Suivant ».
      await expect(page.getByRole('img', { name: 'Silhouette du Pokémon mystère' })).toHaveCount(0);
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('heading', { level: 2, name: /\/ 20 points/ })).toBeFocused();
    await expect(page.locator('section[aria-labelledby="quiz-done"] li')).toHaveCount(10);
    await page.getByRole('button', { name: 'Changer les réglages' }).click();
    await expect(page.getByText(/Record : \d+ \/ 20 points/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Record : \d+ \/ 20 points/)).toBeVisible();
  });

  test('saisie : nom sans accent accepté, indice à 1 point, génération choisie', async ({ page }) => {
    const index = await (await page.request.get('/data/index.json')).json();
    const nameOf = (id: number) => index.entries.find((e: { id: number }) => e.id === id).names.fr as string;
    await page.goto('/quiz');
    await page.getByRole('button', { name: 'Nom à taper' }).click();
    await page.getByRole('button', { name: 'Génération 1' }).click();
    await expect(page.getByText('151 Pokémon')).toBeVisible();
    await page.getByRole('button', { name: 'Commencer' }).click();

    const input = page.getByRole('textbox', { name: 'Nom du Pokémon (français ou anglais)' });
    await expect(input).toBeFocused();
    let id = await mysteryId(page);
    expect(id).toBeLessThanOrEqual(151);
    await input.fill(nameOf(id).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());
    await input.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: /Bravo|Raté/ })).toContainText(`Bravo ! C’est ${nameOf(id)} (+2).`);
    await expect(page.getByText('2 points')).toBeVisible();
    await page.getByRole('button', { name: 'Suivant' }).click();

    id = await mysteryId(page);
    await page.getByRole('button', { name: /^Indice/ }).click();
    await expect(page.getByLabel(new RegExp(`commence par ${nameOf(id).charAt(0)}`))).toBeVisible();
    await input.fill(nameOf(id));
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Bravo|Raté/ })).toContainText('(+1)');
    await page.getByRole('button', { name: 'Suivant' }).click();

    id = await mysteryId(page);
    await page.getByRole('button', { name: 'Je passe' }).click();
    await expect(page.getByRole('status').filter({ hasText: /Bravo|Raté/ })).toContainText(`Raté ! C’était ${nameOf(id)}.`);
    await expect(page.getByText('3 points')).toBeVisible();
  });

  for (const scheme of ['dark', 'light'] as const) {
    test(`accessibilité (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/quiz');
      await page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      await page.getByRole('button', { name: 'Commencer' }).click();
      await page.getByRole('button', { name: /^Indice/ }).click();
      await page.keyboard.press('2');
      await expect(page.getByRole('button', { name: 'Suivant' })).toBeFocused();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }

  test('défi du jour : mêmes Pokémon pour tous, un seul essai, résultat partageable', async ({ page, browser, browserName }, info) => {
    await page.goto('/quiz');
    await page.getByRole('button', { name: 'Jouer le défi' }).click();
    const first = await mysteryId(page);
    // Un autre visiteur (autre contexte, sans données) a le même premier Pokémon.
    const other = await browser.newPage();
    await other.goto(page.url());
    await other.getByRole('button', { name: 'Jouer le défi' }).click();
    expect(await mysteryId(other)).toBe(first);
    await other.close();

    for (let i = 1; i <= 10; i++) {
      await expect(page.getByRole('heading', { level: 2, name: `Question ${i} sur 10` })).toBeVisible();
      await page.keyboard.press('1');
      await expect(page.getByRole('status').filter({ hasText: /Bravo|Raté/ })).toBeVisible();
      await page.keyboard.press('Enter');
    }
    await expect(page.getByRole('img', { name: /trouvés sur 10/ })).toBeVisible();
    if (browserName === 'chromium' && info.project.name === 'desktop') {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByRole('button', { name: 'Partager' }).click();
      await expect(page.getByText('Résultat copié !')).toBeVisible();
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text).toMatch(/^Pokédex – Défi du .+\n\d+\/20 points\n[🟩🟨🟥]{10}\n.+\/quiz$/u);
    }
    // Résultat enregistré (IndexedDB, écriture asynchrone), puis rechargement : déjà joué.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<string>((resolve) => {
              const req = indexedDB.open('pokedex');
              req.onsuccess = () => {
                const get = req.result.transaction('kv').objectStore('kv').get('quiz');
                get.onsuccess = () => resolve(String(get.result?.value ?? ''));
                get.onerror = () => resolve('');
              };
              req.onerror = () => resolve('');
            }),
        ),
      )
      .toMatch(/"daily":\{"\d{4}-\d\d-\d\d"/);
    await page.reload();
    await expect(page.getByText(/Déjà joué aujourd’hui/)).toBeVisible();
    await expect(page.getByText('Série : 1 jour')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Jouer le défi' })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  });
});
