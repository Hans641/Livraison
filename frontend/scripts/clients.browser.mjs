import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const password = process.env.E2E_ORDERS_PASSWORD;
const captures = process.env.UI_CLIENTS_SCREENSHOTS_DIR;
assert.equal(base.hostname, '127.0.0.1');
assert.ok(password);
if (captures) await mkdir(captures, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});

async function login(page, username) {
  await page.goto(new URL('/app/connexion', base).href);
  await page.getByRole('textbox', { name: 'Identifiant' }).fill(username);
  await page.getByLabel(/^Mot de passe/).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.waitForURL(url => url.pathname !== '/app/connexion');
}
async function go(page, path) { await page.goto(new URL('/app' + path, base).href); }
async function snap(page, name) {
  if (captures) await page.screenshot({ path: join(captures, name + '.png'), animations: 'disabled' });
}
function mutation(page, path, method, status) {
  return page.waitForResponse(response => new URL(response.url()).pathname === path &&
    response.request().method() === method && response.status() === status);
}

try {
  const name = 'Atelier Polaris Test';
  const email = 'polaris@example.test';
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await login(page, 'gestion-test');
  await go(page, '/clients');
  const table = page.getByRole('table', { name: 'Liste des clients' });
  await table.getByRole('link', { name: 'Maison Atlas', exact: true }).waitFor();
  await snap(page, '01-clients');
  for (const [width, height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Largeur ' + width);
    if (width === 768) await snap(page, '02-tablette');
    if (width === 390) await snap(page, '03-mobile');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addScriptTag({ content: axe.source });
  assert.deepEqual(await page.evaluate(async () => (await axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))), []);

  await page.getByRole('link', { name: 'Nouveau client' }).click();
  await page.getByRole('button', { name: 'Créer le client' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'client-nom');
  await page.getByRole('textbox', { name: 'Nom complet' }).fill(name);
  await page.getByRole('textbox', { name: 'Téléphone' }).fill('+000 010 020');
  await page.getByRole('textbox', { name: 'Adresse électronique' }).fill(email);
  await page.getByRole('textbox', { name: 'Adresse principale' }).fill('Dépôt Polaris');
  await snap(page, '04-creation');
  let submissions = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/clients') submissions++;
  });
  const created = mutation(page, '/api/clients', 'POST', 201);
  await page.getByRole('button', { name: 'Créer le client' }).evaluate(button => { button.click(); button.click(); });
  const client = await (await created).json();
  assert.equal(submissions, 1);
  await page.getByRole('heading', { name }).waitFor();

  await page.getByRole('link', { name: 'Retour aux clients' }).click();
  const searched = page.waitForRequest(req => new URL(req.url()).pathname === '/api/clients/search' &&
    req.postDataJSON()?.recherche === email);
  await page.getByRole('searchbox', { name: 'Rechercher un client' }).fill(email);
  const searchRequest = await searched;
  assert.ok(!searchRequest.url().includes('polaris') && !page.url().includes('polaris'));
  await page.getByRole('combobox', { name: 'Commandes' }).selectOption('false');
  await page.getByRole('combobox', { name: 'Adresse électronique' }).selectOption('true');
  await table.getByRole('link', { name, exact: true }).waitFor();
  await snap(page, '05-filtres');
  await table.getByRole('link', { name, exact: true }).click();
  await page.getByRole('link', { name: 'Modifier le client' }).click();
  await page.getByRole('textbox', { name: 'Adresse principale' }).fill('Relais Polaris');
  await snap(page, '06-modification');
  const edited = mutation(page, '/api/clients/' + client.id, 'PUT', 200);
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await edited;
  await page.getByText('Relais Polaris', { exact: true }).waitFor();
  await snap(page, '07-coordonnees');

  await page.getByRole('link', { name: 'Nouvelle commande', exact: true }).click();
  await page.getByRole('button', { name: 'Changer de client' }).waitFor();
  await page.getByText('Relais Polaris', { exact: true }).waitFor();
  await snap(page, '08-client-preselectionne');
  await page.getByLabel('Adresse d’enlèvement').fill('Dépôt Nord');
  await page.getByLabel('Adresse de livraison').fill('Relais Sud');
  await page.getByLabel('Zone de livraison').fill('Secteur 1');
  await page.getByLabel('Distance (km)').fill('10');
  await page.getByLabel('Date et heure prévues').fill('2032-10-12T13:45');
  await page.getByLabel('Poids (kg)').fill('2');
  await page.getByLabel('Volume (m³)').fill('0.25');
  const orderSaved = mutation(page, '/api/orders', 'POST', 201);
  await page.getByRole('button', { name: 'Créer la commande' }).click();
  const order = await (await orderSaved).json();
  assert.equal(order.clientId, client.id);
  await page.getByRole('heading', { name: order.numero }).waitFor();

  await go(page, '/clients/' + client.id);
  await page.getByRole('list', { name: 'Répartition cumulée des commandes par statut' }).getByText('Créée').waitFor();
  await page.getByRole('table', { name: 'Commandes du client' }).getByRole('link', { name: order.numero }).waitFor();
  await snap(page, '09-activite-historique');
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  const refused = mutation(page, '/api/clients/' + client.id, 'DELETE', 409);
  await page.getByRole('dialog', { name: 'Supprimer ce client ?' }).getByRole('button', { name: 'Supprimer définitivement' }).click();
  await refused;
  await page.getByText('Suppression impossible', { exact: true }).waitFor();
  assert.deepEqual(errors, []);

  const operator = await browser.newPage();
  operator.setDefaultTimeout(10000);
  await login(operator, 'operations-test');
  await go(operator, '/clients/' + client.id);
  await operator.getByRole('heading', { name }).waitFor();
  assert.equal(await operator.getByRole('link', { name: 'Nouvelle commande' }).count(), 0);
  assert.equal(await operator.getByText('Montant cumulé des commandes', { exact: false }).count(), 0);
  await go(operator, '/clients/' + client.id + '/modifier');
  await operator.waitForURL(url => url.pathname === '/app/acces-refuse');
} finally {
  await browser.close();
}
