import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const password = process.env.E2E_ORDERS_PASSWORD;
const captures = process.env.UI_DELIVERERS_SCREENSHOTS_DIR;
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
async function updateStatus(page, status) {
  await page.getByRole('link', { name: 'Modifier le livreur' }).click();
  await page.getByRole('combobox', { name: 'Disponibilité' }).selectOption(status);
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await page.getByRole('dialog', { name: 'Changer la disponibilité ?' }).getByRole('button', { name: 'Confirmer le changement' }).click();
  await page.waitForURL(url => /^\/app\/livreurs\/\d+$/.test(url.pathname));
}
async function action(page, order, label) {
  await page.getByRole('button', { name: 'Actions pour ' + order }).click();
  await page.getByRole('menuitem', { name: label, exact: true }).click();
}

try {
  const name = 'Équipe Cargo Démonstration';
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await login(page, 'gestion-test');
  await go(page, '/livreurs');
  const table = page.getByRole('table', { name: 'Liste des livreurs' });
  await table.getByRole('link', { name: 'Équipe Cyclo', exact: true }).waitFor();
  const menu = table.getByRole('button', { name: 'Actions pour Équipe Cyclo' });
  await menu.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Consulter la fiche' }).waitFor();
  await page.keyboard.press('Escape');
  await snap(page, '01-equipe');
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

  await page.getByRole('link', { name: 'Nouveau livreur' }).click();
  await page.getByRole('button', { name: 'Créer le livreur' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'courier-nom');
  await page.getByRole('textbox', { name: 'Nom complet' }).fill(name);
  await page.getByRole('textbox', { name: 'Téléphone' }).fill('0000000000');
  await page.getByRole('textbox', { name: 'Véhicule' }).fill('Vélo cargo');
  await page.getByRole('textbox', { name: 'Zone d’intervention' }).fill('Secteur 1');
  await page.getByRole('spinbutton', { name: 'Capacité maximale (kg)' }).fill('20');
  await snap(page, '04-creation');
  let creates = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/deliverers') creates++;
  });
  const saved = page.waitForResponse(response => response.request().method() === 'POST' &&
    new URL(response.url()).pathname === '/api/deliverers' && response.status() === 201);
  await page.getByRole('button', { name: 'Créer le livreur' }).evaluate(button => { button.click(); button.click(); });
  const courier = await (await saved).json();
  assert.equal(creates, 1);
  await page.waitForURL(url => url.pathname === '/app/livreurs/' + courier.id);
  await page.getByRole('heading', { name }).waitFor();

  await page.getByRole('link', { name: 'Retour aux livreurs' }).click();
  await page.getByRole('searchbox', { name: 'Rechercher un livreur par nom' }).fill('Cargo Démonstration');
  await page.waitForURL(url => url.searchParams.get('recherche') === 'Cargo Démonstration');
  await page.getByRole('textbox', { name: 'Zone' }).fill('Secteur 1');
  await page.getByRole('button', { name: 'Filtrer', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('zone') === 'Secteur 1');
  await table.getByRole('link', { name, exact: true }).waitFor();
  await snap(page, '05-filtres');
  await table.getByRole('link', { name, exact: true }).click();
  await updateStatus(page, 'PAUSE');
  await page.getByText('En pause', { exact: true }).waitFor();
  await updateStatus(page, 'DISPONIBLE');
  await page.getByText('Disponible', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Modifier le livreur' }).click();
  await page.getByRole('spinbutton', { name: 'Capacité maximale (kg)' }).fill('22');
  await snap(page, '06-modification');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await page.getByRole('dialog', { name: 'Abandonner les modifications ?' }).getByRole('button', { name: 'Annuler' }).click();
  assert.equal(await page.getByRole('spinbutton', { name: 'Capacité maximale (kg)' }).inputValue(), '22');
  await page.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await page.waitForURL(url => url.pathname === '/app/livreurs/' + courier.id);

  const reference = 'EXP-2030-0007';
  await go(page, '/suivi?reference=0007');
  await action(page, reference, 'Attribuer manuellement');
  const manual = page.getByRole('dialog', { name: 'Attribution manuelle' });
  await manual.getByRole('radio', { name }).check();
  await manual.getByRole('button', { name: 'Confirmer l’attribution' }).click();
  await page.getByText('Livreur attribué', { exact: true }).waitFor();
  await go(page, '/livreurs/' + courier.id);
  await page.getByText(/Poids cumulé des colis actifs/).waitFor();
  await snap(page, '07-fiche-capacite');
  const active = page.getByRole('tab', { name: 'Commandes actives' });
  await active.click();
  await page.getByRole('table', { name: 'Commandes actives du livreur' }).getByRole('link', { name: reference }).click();
  await page.waitForURL(url => /^\/app\/commandes\/\d+$/.test(url.pathname));
  for (const [label, path] of [['Prendre en charge', '/pickup'], ['Démarrer la livraison', '/start']]) {
    await action(page, reference, label);
    const updated = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(path) && response.status() === 200);
    await page.getByRole('dialog', { name: 'Confirmer l’action' }).getByRole('button', { name: 'Confirmer', exact: true }).click();
    await updated;
  }
  await action(page, reference, 'Confirmer la livraison');
  const proof = page.getByRole('dialog', { name: 'Confirmer la livraison' });
  await proof.getByRole('textbox', { name: 'Nom du réceptionnaire' }).fill('Accueil test');
  await proof.getByRole('button', { name: 'Confirmer la livraison' }).click();
  await page.getByRole('list', { name: 'Chronologie des jalons' }).getByText('Livraison confirmée', { exact: true }).waitFor();
  await go(page, '/livreurs/' + courier.id);
  await page.getByRole('tab', { name: 'Historique' }).click();
  await page.getByRole('table', { name: 'Historique du livreur' }).getByRole('link', { name: reference }).waitFor();
  await snap(page, '08-historique');
  await page.getByRole('tab', { name: 'Performances' }).click();
  await page.getByRole('list', { name: 'Nombre de commandes par statut' }).getByText('Livrée').waitFor();
  await snap(page, '09-performances');
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await page.getByRole('dialog', { name: 'Supprimer ce livreur ?' }).getByRole('button', { name: 'Supprimer définitivement' }).click();
  await page.getByText('Suppression impossible', { exact: true }).waitFor();
  assert.deepEqual(errors, []);

  const operator = await browser.newPage();
  operator.setDefaultTimeout(10000);
  await login(operator, 'operations-test');
  await go(operator, '/livreurs/' + courier.id);
  await operator.getByRole('heading', { name }).waitFor();
  assert.equal(await operator.getByRole('link', { name: 'Modifier le livreur' }).count(), 0);
  await go(operator, '/livreurs/' + courier.id + '/modifier');
  await operator.waitForURL(url => url.pathname === '/app/acces-refuse');
} finally {
  await browser.close();
}
