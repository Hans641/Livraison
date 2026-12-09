import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
assert.equal(base.hostname, '127.0.0.1');
assert.ok(process.env.E2E_ORDERS_PASSWORD);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});
const captures = process.env.UI_ANALYTICS_SCREENSHOTS_DIR;
if (captures) await mkdir(captures, { recursive: true });

async function login(username) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  await page.goto(new URL('/app/connexion', base).href);
  await page.getByRole('textbox', { name: 'Identifiant' }).fill(username);
  await page.getByLabel(/^Mot de passe/).fill(process.env.E2E_ORDERS_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await page.getByRole('heading', { name: 'Tableau de bord', exact: true }).waitFor();
  return page;
}

async function capture(page, name) {
  if (!captures) return;
  const style = await page.addStyleTag({ content: '.shell-frame{height:auto!important;min-height:100dvh;overflow:visible!important}.shell-content{overflow:visible!important}' });
  try {
    await page.screenshot({ path: join(captures, name + '.png'), fullPage: true, animations: 'disabled' });
  } finally {
    await style.evaluate(node => node.remove());
  }
}

try {
  const page = await login('gestion-test');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.getByRole('link', { name: 'Statistiques', exact: true }).click();
  const main = page.getByRole('main');
  await main.getByRole('heading', { name: 'Taux de réussite' }).waitFor();
  await page.waitForFunction(() => {
    const canvas = document.querySelector('app-analytics-chart canvas');
    if (!canvas?.width) return false;
    return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some(value => value > 0);
  });
  await main.getByRole('heading', { name: 'Revenu par kilomètre' }).waitFor();
  await capture(page, 'statistiques-desktop');
  await main.getByText('Consulter les valeurs').focus();
  await page.keyboard.press('Enter');
  assert.ok(await main.getByRole('table', { name: 'Séries de la période et de la référence' }).isVisible());
  for (const [width, height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,900],[390,844]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await main.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'Débordement à ' + width);
  }
  await capture(page, 'statistiques-mobile');
  await page.setViewportSize({ width: 1440, height: 900 });
  const nav = main.getByRole('navigation', { name: 'Sections des statistiques' });
  for (const section of ['Commandes', 'Livraisons', 'Livreurs', 'Clients', 'Incidents', 'Finances']) {
    await nav.getByRole('button', { name: section, exact: true }).click();
    await main.getByRole('heading', { name: section, exact: true }).waitFor();
  }
  await main.getByRole('heading', { name: 'Montant cumulé des commandes' }).waitFor();
  await nav.getByRole('button', { name: 'Commandes', exact: true }).click();
  await main.getByRole('table').filter({ hasText: 'Dimanche' }).waitFor();
  await capture(page, 'statistiques-heatmap');
  await page.addScriptTag({ content: axe.source });
  assert.deepEqual(await page.evaluate(async () => (await axe.run('main', {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(item => [item.id, item.nodes.map(node => node.target)])), []);
  await main.getByLabel('Période', { exact: true }).selectOption('custom');
  await main.getByLabel('Début', { exact: true }).fill('2000-01-01');
  await main.getByLabel('Fin', { exact: true }).fill('2000-01-04');
  await main.getByRole('button', { name: 'Appliquer' }).click();
  await main.getByText('Aucune activité sur les périodes sélectionnées.').waitFor();
  const historical = main.getByRole('region', { name: 'Indicateurs kilométriques historiques' });
  await historical.getByText('0 Ar/km', { exact: true }).waitFor();
  const historicalUrl = '**/api/statistics/deliveries?*';
  await page.route(historicalUrl, route => route.fulfill({ status: 500, json: {} }), { times: 1 });
  await main.getByRole('button', { name: 'Réinitialiser' }).click();
  await historical.getByText('Indicateurs kilométriques indisponibles', { exact: true }).waitFor();
  await historical.getByRole('button', { name: 'Réessayer' }).click();
  await historical.getByRole('heading', { name: 'Distance moyenne' }).waitFor();
  const delayedResponse = Promise.withResolvers();
  const started = Promise.withResolvers();
  const completed = Promise.withResolvers();
  await page.route(url => url.pathname === '/api/statistics/deliveries' && url.searchParams.get('debut') === '2000-01-01',
    async route => {
      started.resolve();
      await delayedResponse.promise;
      await route.fulfill({ json: { nombreLivraisons: 1, distanceTotaleParcourue: 998765, chiffreAffaires: 998765 } })
        .catch(() => { /* L’annulation peut déjà avoir fermé la requête. */ });
      completed.resolve();
    }, { times: 1 });
  await main.getByLabel('Période', { exact: true }).selectOption('custom');
  await main.getByLabel('Début', { exact: true }).fill('2000-01-01');
  await main.getByLabel('Fin', { exact: true }).fill('2000-01-04');
  await main.getByRole('button', { name: 'Appliquer' }).click();
  await started.promise;
  await main.getByRole('button', { name: 'Réinitialiser' }).click();
  await historical.getByRole('heading', { name: 'Distance moyenne' }).waitFor();
  const currentMileage = await historical.innerText();
  delayedResponse.resolve();
  await completed.promise;
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
  assert.equal(await historical.innerText(), currentMileage);

  await nav.getByRole('button', { name: 'Rapports' }).click();
  await main.getByLabel('Rapport', { exact: true }).selectOption('finance');
  await main.getByRole('heading', { name: 'Rapport · Finances', exact: true }).waitFor();
  const downloading = page.waitForEvent('download');
  await main.getByRole('button', { name: 'Exporter le rapport CSV' }).click();
  const download = await downloading;
  assert.equal(download.suggestedFilename(), 'livraison-finance.csv');
  assert.equal(await download.failure(), null);
  assert.deepEqual(errors, []);

  const operator = await login('operations-test');
  assert.equal(await operator.getByRole('link', { name: 'Statistiques', exact: true }).count(), 0);
  assert.equal((await operator.request.get(new URL('/api/statistics/analytics/export', base).href)).status(), 403);
} finally {
  await browser.close();
}
