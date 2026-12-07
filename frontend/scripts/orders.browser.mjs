import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const password = process.env.E2E_ORDERS_PASSWORD;
const screenshots = process.env.UI_SCREENSHOTS_DIR;
assert.equal(base.hostname, '127.0.0.1');
assert.ok(password, 'Ce test nécessite le serveur Spring/H2 isolé.');
if (screenshots) await mkdir(screenshots, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});
const errors = [];

async function login(page, username) {
  await page.goto(new URL('/app/commandes', base).href);
  await page.getByRole('textbox', { name: 'Identifiant' }).fill(username);
  await page.getByLabel(/^Mot de passe/).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/app/commandes');
}

async function snap(page, name) {
  if (!screenshots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(screenshots, name + '.png'), fullPage: false, animations: 'disabled' });
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  await login(page, 'gestion-test');
  const table = page.getByRole('table', { name: 'Liste des commandes' });
  const summary = page.getByRole('region', { name: 'Statistiques des commandes' });
  await table.getByRole('link', { name: 'EXP-2030-0026' }).waitFor();
  await summary.getByText('26', { exact: true }).waitFor();
  await summary.getByText('5', { exact: true }).waitFor();
  await page.getByText('26 résultats').waitFor();
  assert.equal(await table.getByRole('row').count(), 11);
  assert.equal(await table.getByRole('columnheader', { name: 'Montant' }).count(), 1);
  await snap(page, '01-commandes-desktop');

  for (const [width, height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Largeur ' + width);
    if (width === 768) await snap(page, '06-commandes-tablette');
    if (width === 390) {
      assert.equal(await page.locator('.ui-table-scroll').evaluate(el => el.scrollWidth > el.clientWidth), true);
      await snap(page, '07-commandes-mobile');
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => (await axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })));
  assert.deepEqual(violations, []);

  await page.getByRole('button', { name: 'Page suivante' }).click();
  await page.waitForURL(url => url.searchParams.get('page') === '1');
  await page.locator('button[aria-label="Page 2"][aria-current=page]').waitFor();
  const sorted = page.waitForRequest(req =>
    new URL(req.url()).pathname === '/api/orders' && new URL(req.url()).searchParams.get('sort') === 'numero,asc');
  await table.getByRole('button', { name: 'Référence', exact: true }).focus();
  await page.keyboard.press('Enter');
  await sorted;
  await table.getByRole('link', { name: 'EXP-2030-0001' }).waitFor();
  assert.equal(await table.getByRole('columnheader', { name: 'Référence' }).getAttribute('aria-sort'), 'ascending');
  await page.getByLabel('Par page').selectOption('20');
  await page.waitForURL(url => url.searchParams.get('size') === '20');
  await table.getByRole('link', { name: 'EXP-2030-0020' }).waitFor();

  const search = page.getByRole('searchbox', { name: 'Rechercher par référence' });
  await search.fill('0025');
  await page.waitForURL(url => url.searchParams.get('reference') === '0025');
  await page.getByText('1 résultat', { exact: true }).waitFor();
  await snap(page, '02-commandes-recherche');
  await page.getByRole('button', { name: 'Filtres', exact: true }).click();
  const filters = page.getByRole('dialog', { name: 'Filtres des commandes' });
  await filters.getByLabel('Statut', { exact: true }).selectOption('CREEE');
  await filters.getByLabel('Priorité', { exact: true }).selectOption('NORMALE');
  await filters.getByLabel('Livraison prévue à partir du').fill('2030-01-25');
  await filters.getByLabel('Livraison prévue jusqu’au').fill('2030-01-25');
  await filters.getByRole('button', { name: 'Appliquer les filtres' }).click();
  await page.waitForURL(url => url.searchParams.get('plannedTo') === '2030-01-25');
  await table.getByRole('link', { name: 'EXP-2030-0025' }).waitFor();
  await page.getByRole('button', { name: 'Filtres 4' }).waitFor();
  await snap(page, '03-commandes-filtres');

  const actions = page.getByRole('button', { name: 'Actions pour EXP-2030-0025', exact: true });
  await actions.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Actions pour EXP-2030-0025' });
  await menu.waitFor();
  await snap(page, '04-commandes-actions');
  await menu.getByRole('menuitem', { name: 'Consulter les détails' }).click();
  await page.getByRole('heading', { name: 'EXP-2030-0025' }).waitFor();
  assert.equal(new URL(page.url()).searchParams.get('reference'), '0025');
  await page.reload();
  await page.getByRole('heading', { name: 'EXP-2030-0025' }).waitFor();
  await page.getByRole('heading', { name: 'Jalons enregistrés' }).waitFor();
  await snap(page, '05-commande-detail');
  const detail = page.url();
  await page.getByRole('navigation', { name: 'Fil d’Ariane' }).getByRole('link', { name: 'Commandes' }).click();
  await page.waitForURL(url => url.pathname === '/app/commandes' && url.searchParams.get('reference') === '0025');

  await page.goto(detail);
  await page.getByRole('heading', { name: 'EXP-2030-0025' }).waitFor();
  await page.getByRole('button', { name: 'Actions pour EXP-2030-0025', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Annuler la commande' }).click();
  const confirm = page.getByRole('dialog', { name: 'Confirmer l’action' });
  await confirm.getByText(/Annuler la commande/).waitFor();
  const mutation = page.waitForResponse(resp => resp.request().method() === 'POST' && resp.url().endsWith('/cancel'));
  await confirm.getByRole('button', { name: 'Confirmer', exact: true }).click();
  assert.equal((await mutation).status(), 200);
  await page.getByText('Commande mise à jour').waitFor();
  await page.getByText('Annulée', { exact: true }).waitFor();

  await page.getByRole('link', { name: 'Retour aux commandes' }).click();
  await page.getByText('Aucune commande ne correspond à ces critères').waitFor();
  await snap(page, '08-commandes-vide');

  await page.route(url => url.pathname === '/api/orders',
    route => route.fulfill({ status: 503, json: { message: 'Indisponible' } }), { times: 1 });
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await table.getByRole('button', { name: 'Réessayer' }).waitFor();
  await snap(page, '09-commandes-erreur');
  await table.getByRole('button', { name: 'Réessayer' }).click();
  await table.getByText('Aucune commande ne correspond à ces critères').waitFor();

  const operator = await browser.newPage();
  await login(operator, 'operations-test');
  await operator.getByRole('table', { name: 'Liste des commandes' }).getByRole('link', { name: 'EXP-2030-0026' }).waitFor();
  assert.equal(await operator.getByRole('columnheader', { name: 'Montant' }).count(), 0);
  await operator.goto(detail);
  await operator.getByRole('heading', { name: 'EXP-2030-0025' }).waitFor();
  assert.equal(await operator.getByRole('heading', { name: 'Montant' }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('Commandes Chromium / Spring H2 : pagination, recherche, filtres, tri, détail, mutation, finances et états vérifiés.');
} finally {
  await browser.close();
}
