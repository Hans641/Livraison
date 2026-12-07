import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const password = process.env.E2E_ORDERS_PASSWORD;
const captures = process.env.UI_TRACKING_SCREENSHOTS_DIR;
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

async function snap(page, name) {
  if (captures) await page.screenshot({ path: join(captures, name + '.png'), animations: 'disabled' });
}

async function chooseAction(page, reference, label) {
  await page.getByRole('button', { name: 'Actions pour ' + reference, exact: true }).click();
  await page.getByRole('menuitem', { name: label, exact: true }).click();
}

function apiResponse(page, path, status) {
  return page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname.startsWith('/api/orders/') && url.pathname.endsWith(path) && response.status() === status;
  });
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const exceptions = [];
  page.on('pageerror', error => exceptions.push(error.message));
  await login(page, 'operations-test');
  await page.goto(new URL('/app/suivi', base).href);
  const table = page.getByRole('table', { name: 'Liste des livraisons' });
  await table.getByRole('link', { name: 'EXP-2030-0025' }).waitFor();
  // L’écriture exécutée par order-editor.browser.mjs apparaît dans le suivi.
  const createdRow = table.getByRole('row').filter({ hasText: 'Dépôt Sillage' });
  await createdRow.waitFor();
  const createdRef = await createdRow.getByRole('link').innerText();
  await page.getByText('En attente d’attribution', { exact: true }).waitFor();
  await snap(page, '01-suivi-des-livraisons');

  for (const [width, height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844]]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Largeur ' + width);
    if (width === 768) await snap(page, '02-suivi-tablette');
    if (width === 390) await snap(page, '03-suivi-mobile');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addScriptTag({ content: axe.source });
  assert.deepEqual(await page.evaluate(async () => (await axe.run({
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id }) => id)), []);

  await page.getByRole('button', { name: 'Page suivante' }).click();
  await page.waitForURL(url => url.searchParams.get('page') === '1');
  await page.locator('[aria-label="Page 2"][aria-current="page"]').waitFor();
  await page.getByRole('button', { name: 'Page précédente' }).click();
  await createdRow.waitFor();

  await chooseAction(page, createdRef, 'Attribuer manuellement');
  const manual = page.getByRole('dialog', { name: 'Attribution manuelle' });
  await manual.getByRole('radio', { name: 'Équipe Transit' }).waitFor();
  const query = manual.getByRole('searchbox', { name: 'Rechercher par nom' });
  await query.fill('Sans résultat');
  await manual.getByText('Aucun livreur éligible ne correspond à cette recherche.').waitFor();
  await query.fill('Transit');
  await manual.getByRole('radio', { name: 'Équipe Transit' }).focus();
  await page.keyboard.press('Space');
  await snap(page, '04-attribution-manuelle');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await manual.evaluate(element => element.getBoundingClientRect().width <= innerWidth), true);
  await snap(page, '09-attribution-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });
  let manualPosts = 0;
  const countAssignment = request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/assign')) manualPosts++;
  };
  page.on('request', countAssignment);
  const manualSaved = apiResponse(page, '/assign', 200);
  await manual.getByRole('button', { name: 'Confirmer l’attribution' }).evaluate(button => {
    button.click();
    button.click();
  });
  assert.equal((await (await manualSaved).json()).nomLivreur, 'Équipe Transit');
  await createdRow.getByText('Équipe Transit', { exact: true }).waitFor();
  page.off('request', countAssignment);
  assert.equal(manualPosts, 1);

  const autoRef = 'EXP-2030-0019';
  await chooseAction(page, autoRef, 'Attribuer automatiquement');
  const confirm = page.getByRole('dialog', { name: 'Confirmer l’action' });
  await confirm.waitFor();
  await snap(page, '05-attribution-automatique');
  const auto = apiResponse(page, '/assign', 200);
  await confirm.getByRole('button', { name: 'Confirmer', exact: true }).click();
  assert.equal((await (await auto).json()).nomLivreur, 'Équipe Cyclo');
  await page.getByText('Attribution automatique réussie', { exact: true }).waitFor();
  await snap(page, '06-resultat-attribution');

  const referenceSearch = page.getByRole('searchbox', { name: 'Rechercher par référence' });
  await referenceSearch.fill('0013');
  await table.getByRole('link', { name: 'EXP-2030-0013' }).waitFor();
  await chooseAction(page, 'EXP-2030-0013', 'Attribuer automatiquement');
  const rejected = apiResponse(page, '/assign', 422);
  await confirm.getByRole('button', { name: 'Confirmer', exact: true }).click();
  await rejected;
  await page.getByText(/Aucun livreur eligible/).waitFor();
  await referenceSearch.fill('');
  await table.getByRole('link', { name: createdRef }).waitFor();
  await table.getByRole('link', { name: createdRef }).click();
  await page.waitForURL(url => /^\/app\/suivi\/\d+$/.test(url.pathname));
  await page.reload();
  await page.getByRole('heading', { name: createdRef }).waitFor();
  const timeline = page.getByRole('list', { name: 'Chronologie des jalons' });
  await timeline.getByText('Attribution', { exact: true }).waitFor();

  for (const [label, path, milestone] of [
    ['Prendre en charge', '/pickup', 'Prise en charge'],
    ['Démarrer la livraison', '/start', 'Départ en livraison'],
  ]) {
    await chooseAction(page, createdRef, label);
    const updated = apiResponse(page, path, 200);
    await confirm.getByRole('button', { name: 'Confirmer', exact: true }).click();
    await updated;
    await timeline.getByText(milestone, { exact: true }).waitFor();
  }
  await snap(page, '07-chronologie');
  await chooseAction(page, createdRef, 'Confirmer la livraison');
  const proof = page.getByRole('dialog', { name: 'Confirmer la livraison' });
  await proof.getByRole('textbox', { name: 'Nom du réceptionnaire' }).fill('Accueil logistique');
  await snap(page, '08-confirmation-livraison');
  const delivered = apiResponse(page, '/deliver', 200);
  await proof.getByRole('button', { name: 'Confirmer la livraison' }).click();
  assert.ok((await (await delivered).json()).codeConfirmation);
  await timeline.getByText('Livraison confirmée', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Retour au suivi' }).click();
  await page.getByRole('region', { name: 'Statistiques de suivi' }).getByText('5', { exact: true }).waitFor();
  assert.deepEqual(exceptions, []);

  const reader = await browser.newPage();
  await login(reader, 'lecture-test');
  await reader.goto(new URL('/app/suivi', base).href);
  await reader.waitForURL(url => url.pathname === '/app/acces-refuse');
} finally {
  await browser.close();
}
