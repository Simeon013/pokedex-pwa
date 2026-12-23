import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** Audit automatique WCAG 2.1 A/AA (axe-core) de chaque page, en thème sombre et clair. */
const PAGES: Array<[string, string, string]> = [
  ['accueil', '/', 'Pokémon du jour'],
  ['liste', '/pokedex', '1 025 Pokémon'],
  ['fiche', '/pokemon/6', 'Pokémon Flamme'],
  ['collection', '/collection', 'Progression par région'],
  ['comparateur', '/compare?ids=6,9,3', 'Statistiques de base'],
  ['équipes', '/team', 'Votre équipe est vide.'],
  ['réglages', '/settings', 'Données et hors ligne'],
];

for (const scheme of ['dark', 'light'] as const) {
  test.describe(`accessibilité (${scheme})`, () => {
    test.use({ colorScheme: scheme, reducedMotion: 'reduce' });
    for (const [name, url, marker] of PAGES) {
      test(name, async ({ page }) => {
        await page.goto(url);
        await expect(page.locator('main').getByText(marker.replace(' ', '\u202f')).or(page.locator('main').getByText(marker)).first()).toBeVisible();
        await page.waitForTimeout(800);
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        const summary = violations.map((v) => `${v.id} (${v.impact}) ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' → ' + (n.failureSummary ?? '').split('\n')[1]).join(' | ')}`);
        expect(summary, summary.join('\n')).toEqual([]);
      });
    }
  });
}
