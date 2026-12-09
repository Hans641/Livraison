import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
assert.equal(base.hostname, '127.0.0.1');
assert.ok(process.env.E2E_ORDERS_PASSWORD);
const captures = process.env.UI_RESPONSIVE_SCREENSHOTS_DIR;
if (captures) await mkdir(captures, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});
const widths = [2560, 1920, 1440, 1366, 1280, 1024, 768, 430, 390, 375, 360, 320];
const routes = [
  ['dashboard', 'Tableau de bord'], ['commandes', 'Commandes'], ['commandes/nouvelle', 'Nouvelle commande'],
  ['suivi', 'Suivi des livraisons'], ['livreurs', 'Livreurs'], ['clients', 'Clients'], ['incidents', 'Incidents'],
  ['statistiques', 'Statistiques'], ['acces-refuse', 'Accès refusé'],
];

async function reflow(page, title) {
  const result = await page.evaluate(() => {
    const main = document.querySelector('main');
    const root = document.documentElement;
    return { viewport: innerWidth, doc: root.scrollWidth, main: main?.clientWidth, content: main?.scrollWidth };
  });
  assert.ok(result.doc <= result.viewport + 1 && (!result.main || result.content <= result.main + 1),
    title + ' : ' + JSON.stringify(result));
}

async function checkAxe(page) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => (await axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(item => [item.id, item.nodes.map(node => node.target)]));
  assert.deepEqual(violations, []);
}

async function capture(page, name) {
  if (captures) await page.screenshot({ path: join(captures, name + '.png'), animations: 'disabled' });
}

try {
  const page = await browser.newPage({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('/app/connexion', base).href);
  await reflow(page, 'Connexion');
  await capture(page, 'connexion-320');
  await page.getByRole('textbox', { name: 'Identifiant' }).fill('gestion-test');
  await page.getByLabel(/^Mot de passe/).fill(process.env.E2E_ORDERS_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.getByRole('heading', { name: 'Tableau de bord', exact: true }).waitFor();

  const main = page.getByRole('main');
  const hamburger = page.getByRole('button', { name: /ouvrir.*navigation|ouvrir.*menu/i });
  await hamburger.click();
  const drawer = page.getByRole('dialog', { name: 'Navigation' });
  await drawer.waitFor();
  await capture(page, 'navigation-320');
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden' });
  assert.equal(await hamburger.evaluate(node => node === document.activeElement), true);

  for (const [route, title] of routes) {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(new URL('/app/' + route, base).href);
    await main.getByRole('heading', { name: title, exact: true }).waitFor();
    const table = main.locator('ui-data-table table').first();
    if (await table.count()) await page.waitForFunction(() => !document.querySelector('main ui-data-table table[aria-busy="true"]'));
    for (const width of widths) {
      await page.setViewportSize({ width, height: width <= 768 ? 820 : 900 });
      await page.evaluate(() => new Promise(resolve => {
        // Headless Chromium peut suspendre les frames pendant les changements de fenêtre.
        const fallback = setTimeout(resolve, 100);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          clearTimeout(fallback);
          resolve();
        }));
      }));
      await reflow(page, route + ' à ' + width);
    }
    await page.setViewportSize({ width: 667, height: 375 });
    await reflow(page, route + ' en paysage');
    if (['dashboard', 'commandes/nouvelle', 'statistiques'].includes(route)) {
      await page.setViewportSize({ width: 390, height: 844 });
      await capture(page, route.replace('/', '-') + '-390');
    }
  }

  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(new URL('/app/incidents', base).href);
  const toggle = main.getByRole('button', { name: 'Afficher les filtres' });
  await toggle.waitFor();
  const category = main.getByRole('combobox', { name: 'Catégorie' });
  assert.equal(await category.isVisible(), false);
  assert.equal(await main.getByRole('searchbox').isVisible(), true);
  await toggle.click();
  await category.waitFor();
  assert.equal(await main.getByRole('button', { name: 'Masquer les filtres' }).getAttribute('aria-expanded'), 'true');
  await reflow(page, 'Filtres des incidents ouverts');
  await capture(page, 'filtres-incidents-320');
  await checkAxe(page);
  await page.goto(new URL('/app/commandes', base).href);
  await main.getByRole('button', { name: /^Filtres/ }).click();
  const filterDialog = page.getByRole('dialog');
  await filterDialog.waitFor();
  await capture(page, 'filtres-commandes-320');
  await page.keyboard.press('Escape');
  await filterDialog.waitFor({ state: 'hidden' });
  const reduced = await main.locator('router-outlet + *').evaluate(node => getComputedStyle(node).animationName);
  assert.equal(reduced, 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await main.locator('router-outlet + *').evaluate(node => getComputedStyle(node).animationName), 'ui-fade');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
