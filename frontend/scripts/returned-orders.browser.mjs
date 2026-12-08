import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
assert.equal(base.hostname, '127.0.0.1');
assert.ok(process.env.E2E_ORDERS_PASSWORD);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(new URL('/app/commandes', base).href);
  await page.getByRole('textbox', { name: 'Identifiant' }).fill('operations-test');
  await page.getByLabel(/^Mot de passe/).fill(process.env.E2E_ORDERS_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  const table = page.getByRole('table', { name: 'Liste des commandes' });

  async function findOrder(reference) {
    await page.getByRole('searchbox', { name: 'Rechercher par référence' }).fill(reference);
    await page.waitForURL(url => url.searchParams.get('reference') === reference);
    const link = table.getByRole('link', { name: reference, exact: true });
    await link.waitFor();
    return link;
  }
  async function confirmDialog(reference) {
    await page.getByRole('button', { name: 'Actions pour ' + reference, exact: true }).click();
    await page.getByRole('menuitem', { name: 'Annuler la commande', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Confirmer l’action' });
    await dialog.getByText(new RegExp(reference)).waitFor();
    return dialog;
  }
  async function confirmCancel(dialog, status) {
    const response = page.waitForResponse(item => /\/api\/orders\/\d+\/cancel$/.test(new URL(item.url()).pathname)
      && item.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Confirmer', exact: true }).click();
    assert.equal((await response).status(), status);
  }

  await findOrder('RETOUR-LISTE');
  const row = table.getByRole('row').filter({ has: page.getByRole('link', { name: 'RETOUR-LISTE', exact: true }) });
  await row.getByText('Retournée', { exact: true }).waitFor();
  let dialog = await confirmDialog('RETOUR-LISTE');
  await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await row.getByText('Retournée', { exact: true }).waitFor();
  dialog = await confirmDialog('RETOUR-LISTE');
  await confirmCancel(dialog, 200);
  await row.getByText('Annulée', { exact: true }).waitFor();

  await (await findOrder('RETOUR-DETAIL')).click();
  await page.getByRole('heading', { name: 'RETOUR-DETAIL', exact: true }).waitFor();
  await page.route('**/api/orders/*/cancel', route => route.fulfill({
    status: 409, json: { message: 'Conflit de test' },
  }), { times: 1 });
  await confirmCancel(await confirmDialog('RETOUR-DETAIL'), 409);
  await page.getByText('Action impossible', { exact: true }).waitFor();
  await page.getByText('Conflit de test', { exact: true }).waitFor();
  await page.getByText('Retournée', { exact: true }).waitFor();
  await confirmCancel(await confirmDialog('RETOUR-DETAIL'), 200);
  await page.getByText('Annulée', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Actions pour RETOUR-DETAIL', exact: true }).waitFor({ state: 'hidden' });
} finally {
  await browser.close();
}
