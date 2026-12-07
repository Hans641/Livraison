import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const captures = process.env.UI_INCIDENTS_SCREENSHOTS_DIR;
assert.equal(base.hostname, '127.0.0.1');
assert.ok(process.env.E2E_ORDERS_PASSWORD);
if (captures) await mkdir(captures, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});

async function go(page, path) { await page.goto(new URL('/app' + path, base).href); }
async function login(page, username) {
  await go(page, '/connexion');
  await page.getByRole('textbox', { name: 'Identifiant' }).fill(username);
  await page.getByLabel(/^Mot de passe/).fill(process.env.E2E_ORDERS_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.waitForURL(url => url.pathname !== '/app/connexion');
}
async function snap(page, name) {
  if (captures) await page.screenshot({ path: join(captures, name + '.png'), animations: 'disabled' });
}
function mutation(page, path, method, status) {
  return page.waitForResponse(response => new URL(response.url()).pathname.endsWith(path) &&
    response.request().method() === method && response.status() === status);
}
async function checkAxe(page) {
  await page.addScriptTag({ content: axe.source });
  assert.deepEqual(await page.evaluate(async () => (await axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))), []);
}

try {
  const orderRef = 'EXP-2030-0007';
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await login(page, 'gestion-test');
  await go(page, '/incidents');
  await page.getByRole('heading', { name: 'Incidents', exact: true }).waitFor();
  await page.getByRole('link', { name: 'Signaler un incident' }).click();
  await page.getByRole('button', { name: 'Enregistrer le signalement' }).click();
  await page.getByText('Choisissez une catégorie.', { exact: true }).waitFor();
  await page.getByRole('searchbox', { name: 'Rechercher une commande' }).fill('0007');
  await page.getByRole('button', { name: orderRef, exact: true }).click();
  await page.getByRole('combobox', { name: 'Catégorie' }).selectOption('COLIS_ENDOMMAGE');
  await page.getByRole('textbox', { name: 'Description' }).fill('Emballage endommagé lors du contrôle de test.');
  await snap(page, '01-signalement');
  let posts = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && /^\/api\/orders\/\d+\/incidents$/.test(new URL(request.url()).pathname)) posts++;
  });
  const saved = mutation(page, '/incidents', 'POST', 201);
  await page.getByRole('button', { name: 'Enregistrer le signalement' }).evaluate(button => { button.click(); button.click(); });
  const incident = await (await saved).json();
  assert.equal(posts, 1);
  await page.getByRole('heading', { name: 'INC-' + incident.id }).waitFor();
  await page.getByRole('heading', { name: 'Historique disponible' }).waitFor();
  await snap(page, '02-fiche-historique');

  await page.getByRole('link', { name: orderRef, exact: true }).click();
  await page.getByRole('link', { name: 'Colis endommagé' }).waitFor();
  await snap(page, '03-incident-dans-commande');
  await page.getByRole('link', { name: 'Signaler un incident' }).click();
  await page.getByText(orderRef, { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Changer de commande' }).waitFor();
  await go(page, '/suivi?reference=0007');
  await page.getByRole('link', { name: 'Incident ouvert' }).click();
  const table = page.getByRole('table', { name: 'Liste des incidents' });
  await table.getByRole('link', { name: 'INC-' + incident.id }).waitFor();
  const searched = page.waitForRequest(request => new URL(request.url()).pathname === '/api/incidents/search' &&
    request.postDataJSON()?.reference === orderRef);
  await page.getByRole('searchbox', { name: 'Rechercher par référence' }).fill(orderRef);
  await searched;
  await page.getByRole('combobox', { name: 'Catégorie' }).selectOption('COLIS_ENDOMMAGE');
  await page.getByRole('button', { name: 'Filtrer', exact: true }).click();
  await table.getByRole('link', { name: 'INC-' + incident.id }).waitFor();
  await snap(page, '04-liste-filtres');
  await checkAxe(page);
  for (const [width, height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Largeur ' + width);
    if (width === 768) await snap(page, '05-tablette');
    if (width === 390) await snap(page, '06-mobile');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await table.getByRole('link', { name: 'INC-' + incident.id }).click();
  await page.getByRole('button', { name: 'Résoudre l’incident' }).click();
  const dialog = page.getByRole('dialog', { name: 'Résoudre l’incident' });
  await dialog.getByRole('textbox', { name: 'Commentaire de résolution' }).fill('Emballage de remplacement contrôlé.');
  await snap(page, '07-resolution');
  const resolved = mutation(page, '/resolve', 'PUT', 200);
  await dialog.getByRole('button', { name: 'Confirmer la résolution' }).click();
  const response = await resolved;
  assert.equal(new URL(response.url()).search, '');
  await page.getByText('Résolution enregistrée', { exact: true }).waitFor();
  await snap(page, '08-resolu');
  await go(page, '/suivi?reference=0007');
  await page.getByRole('link', { name: orderRef, exact: true }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Incident ouvert' }).count(), 0);
  await go(page, '/incidents');
  const stats = page.getByRole('region', { name: 'Statistiques des incidents' });
  await stats.getByText('Résolus', { exact: true }).waitFor();
  await stats.getByText('1', { exact: true }).first().waitFor();
  await snap(page, '09-statistiques');
  const orderResponse = await page.request.get(new URL('/api/orders/' + incident.commandeId, base).href);
  assert.equal(orderResponse.status(), 200);
  const order = await orderResponse.json();
  for (const path of ['/clients/' + order.clientId, '/livreurs/' + incident.livreurId]) {
    await go(page, path);
    await page.getByRole('link', { name: 'Colis endommagé', exact: true }).waitFor();
  }
  assert.deepEqual(errors, []);

  const operator = await browser.newPage();
  operator.setDefaultTimeout(10000);
  await login(operator, 'operations-test');
  await go(operator, '/incidents/' + incident.id);
  await operator.getByRole('heading', { name: 'INC-' + incident.id }).waitFor();
  assert.equal(await operator.getByRole('button', { name: 'Résoudre l’incident' }).count(), 0);
  const reader = await browser.newPage();
  reader.setDefaultTimeout(10000);
  await login(reader, 'lecture-test');
  await go(reader, '/incidents/' + incident.id);
  await reader.waitForURL(url => url.pathname === '/app/acces-refuse');
} finally {
  await browser.close();
}
