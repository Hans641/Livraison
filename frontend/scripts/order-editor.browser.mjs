import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const password = process.env.E2E_ORDERS_PASSWORD;
const captures = process.env.UI_FORM_SCREENSHOTS_DIR;
assert.equal(base.hostname, '127.0.0.1');
assert.ok(password, 'Ce test nécessite le serveur Spring/H2 isolé.');
if (captures) await mkdir(captures, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});

async function login(page, username) {
  await page.goto(new URL('/app/commandes', base).href);
  await page.getByRole('textbox', { name: 'Identifiant' }).fill(username);
  await page.getByLabel(/^Mot de passe/).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/app/commandes');
}

async function snap(page, name) {
  if (captures) await page.screenshot({ path: join(captures, name + '.png'), animations: 'disabled' });
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const exceptions = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => exceptions.push(error.message));
  await login(page, 'gestion-test');
  await page.getByRole('link', { name: 'Nouvelle commande' }).click();
  await page.getByRole('heading', { name: 'Nouvelle commande' }).waitFor();
  await snap(page, '01-creation-desktop');

  await page.getByRole('button', { name: 'Créer la commande' }).click();
  await page.getByText('Sélectionnez un client.', { exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'order-clientId');
  await snap(page, '02-validation');

  const search = page.getByRole('searchbox', { name: 'Rechercher un client' });
  const searched = page.waitForRequest(req => new URL(req.url()).pathname === '/api/clients/search' && req.postDataJSON()?.recherche === 'Maison Atlas');
  await search.fill('Maison Atlas');
  await searched;
  const client = page.getByRole('button', { name: /Maison Atlas/ }).first();
  await client.waitFor();
  await snap(page, '03-selection-client');
  await client.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Changer de client' }).waitFor();
  await page.getByLabel('Adresse d’enlèvement').fill('Hub Horizon');
  await page.getByLabel('Adresse de livraison').fill('Dépôt Rivage');
  await page.getByLabel('Zone de livraison').fill('Secteur Est');
  await page.getByLabel('Distance (km)').fill('12.5');
  await page.getByLabel('Date et heure prévues').fill('2032-10-12T13:45');
  await page.getByRole('combobox', { name: 'Priorité' }).selectOption('URGENTE');
  await page.getByLabel('Poids (kg)').fill('3.5');
  const estimated = page.waitForResponse(res => new URL(res.url()).pathname === '/api/orders/estimate' && res.status() === 200);
  await page.getByLabel('Volume (m³)').fill('0.25');
  const estimatedPrice = (await (await estimated).json()).estimation;
  await page.getByText('Frais de livraison estimés').waitFor();
  await page.locator('app-order-recap .price strong').waitFor();
  await snap(page, '04-formulaire-et-recapitulatif');

  for (const [width, height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Largeur ' + width);
    if (width === 768) await snap(page, '05-creation-tablette');
    if (width === 390) await snap(page, '06-creation-mobile');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => (await axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })));
  assert.deepEqual(violations, []);

  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  const discard = page.getByRole('dialog', { name: 'Abandonner les modifications ?' });
  await discard.waitFor();
  await snap(page, '07-confirmation-abandon');
  await discard.getByRole('button', { name: 'Annuler' }).click();
  assert.equal(await page.getByLabel('Adresse de livraison').inputValue(), 'Dépôt Rivage');

  const save = page.getByRole('button', { name: 'Créer la commande' });
  let creates = 0;
  await page.route('**/api/orders', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    creates++;
    if (creates === 1) {
      return route.fulfill({ status: 400, json: { message: 'Données invalides', details: ['zone : Zone invalide pour ce test.'] } });
    }
    await new Promise(resolve => setTimeout(resolve, 250));
    await route.continue();
  });
  await save.click();
  await page.getByText('Zone invalide pour ce test.', { exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'order-zone');
  await page.getByLabel('Zone de livraison').fill('Secteur Sud');
  const created = page.waitForResponse(res => new URL(res.url()).pathname === '/api/orders' && res.status() === 201);
  await save.evaluate(button => { button.click(); button.click(); });
  const order = await (await created).json();
  assert.equal(creates, 2);
  assert.equal(order.statut, 'CREEE');
  assert.equal(order.prix, estimatedPrice);
  await page.waitForURL(url => url.pathname === '/app/commandes/' + order.id);
  await page.getByRole('heading', { name: order.numero }).waitFor();
  await page.getByRole('button', { name: 'Actions pour ' + order.numero }).click();
  await page.getByRole('menuitem', { name: 'Modifier la commande' }).click();
  await page.waitForURL(url => url.pathname === '/app/commandes/' + order.id + '/modifier');
  await page.getByRole('heading', { name: 'Modifier la commande' }).waitFor();
  await page.getByText('Le client reste associé à la commande.').waitFor();
  assert.equal(await page.getByLabel('Adresse de livraison').inputValue(), 'Dépôt Rivage');
  assert.equal(await page.getByRole('button', { name: 'Enregistrer les modifications' }).isDisabled(), true);
  await snap(page, '08-modification');
  await page.getByLabel('Adresse de livraison').fill('Dépôt Sillage');
  const updated = page.waitForResponse(res => res.request().method() === 'PUT' && res.status() === 200);
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  assert.equal((await (await updated).json()).adresseLivraison, 'Dépôt Sillage');
  await page.waitForURL(url => url.pathname === '/app/commandes/' + order.id);
  await page.getByText('Dépôt Sillage', { exact: true }).waitFor();
  assert.deepEqual(exceptions, []);

  const operator = await browser.newPage();
  await login(operator, 'operations-test');
  assert.equal(await operator.getByRole('link', { name: 'Nouvelle commande' }).count(), 0);
  await operator.goto(new URL('/app/commandes/' + order.id + '/modifier', base).href);
  await operator.waitForURL(url => url.pathname === '/app/acces-refuse');
  assert.equal(await operator.getByRole('heading', { name: 'Modifier la commande' }).count(), 0);
} finally {
  await browser.close();
}
