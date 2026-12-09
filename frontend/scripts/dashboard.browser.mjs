import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
const captures = process.env.UI_DASHBOARD_SCREENSHOTS_DIR;
assert.equal(base.hostname, '127.0.0.1');
assert.ok(process.env.E2E_ORDERS_PASSWORD);
if (captures) await mkdir(captures, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});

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

async function snap(page, name) {
  if (!captures) return;
  // Déplie le conteneur à défilement interne pour capturer toutes les sections.
  const style = await page.addStyleTag({ content: `
    .shell-frame { height: auto !important; min-height: 100dvh; overflow: visible !important; }
    .shell-content { overflow: visible !important; }
  ` });
  try {
    await page.screenshot({ path: join(captures, name + '.png'), animations: 'disabled', fullPage: true });
  } finally {
    await style.evaluate(node => node.remove());
  }
}

function response(page, route, status = 200) {
  return page.waitForResponse(item => new URL(item.url()).pathname === '/api/dashboard/' + route && item.status() === status);
}

async function drawn(page, count = 2) {
  await page.waitForFunction(expected => {
    const canvases = [...document.querySelectorAll('app-dashboard-chart canvas')];
    return canvases.length === expected && canvases.every(canvas => {
      if (Math.abs(canvas.getBoundingClientRect().width - canvas.parentElement.clientWidth) > 1) return false;
      if (Math.abs(parseFloat(canvas.style.width) - canvas.parentElement.clientWidth) > 1) return false;
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return data.some((value, index) => index % 4 === 3 && value > 0);
    });
  }, count);
}

try {
  const page = await login('gestion-test');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await drawn(page);
  const main = page.getByRole('main');
  const period = main.getByLabel('Période d’activité');
  await main.getByRole('heading', { name: 'Sur la période', exact: true }).waitFor();
  await main.getByRole('heading', { name: 'Situation actuelle', exact: true }).waitFor();
  const activityHeading = await main.getByRole('heading', { name: 'Sur la période', exact: true }).boundingBox();
  const operationsHeading = await main.getByRole('heading', { name: 'Situation actuelle', exact: true }).boundingBox();
  assert.ok(activityHeading && operationsHeading && Math.abs(activityHeading.y - operationsHeading.y) <= 1,
    'Sur desktop, les en-têtes des deux groupes KPI sont alignés.');
  const recent = main.getByRole('table', { name: 'Commandes récentes' });
  await recent.getByRole('link').first().waitFor();
  await main.getByRole('heading', { name: 'Montants des commandes' }).waitFor();
  await main.getByRole('heading', { name: 'Incidents à traiter' }).waitFor();
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [768, 1024], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await drawn(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Débordement à ' + width);
    if ([1920, 1440, 1366, 768, 390].includes(width)) await snap(page, 'dashboard-' + width);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addScriptTag({ content: axe.source });
  assert.deepEqual(await page.evaluate(async () => (await axe.run('main', {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  })).violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))), []);

  const delayed = main.getByRole('link', { name: 'Voir les commandes en retard' });
  const dashboardPulse = await (await page.request.get(new URL('/api/dashboard/pulse', base).href)).json();
  const pageResponse = page.waitForResponse(item => new URL(item.url()).searchParams.get('delayed') === 'true'
    && new URL(item.url()).pathname === '/api/orders');
  await delayed.focus();
  await page.keyboard.press('Enter');
  const delayedOrders = await (await pageResponse).json();
  assert.equal(delayedOrders.totalElements, dashboardPulse.delayed);
  assert.ok(dashboardPulse.delayed > 10);
  await main.getByRole('heading', { name: 'Commandes en retard', exact: true }).waitFor();
  await main.getByRole('link', { name: delayedOrders.content[0].numero, exact: true }).click();
  await main.getByRole('heading', { name: delayedOrders.content[0].numero, exact: true }).waitFor();
  await page.reload();
  await main.getByRole('link', { name: 'Retour aux commandes' }).click();
  assert.equal(new URL(page.url()).searchParams.get('delayed'), 'true');
  await main.getByRole('heading', { name: 'Commandes en retard', exact: true }).waitFor();
  const nextDelayed = page.waitForResponse(item => {
    const url = new URL(item.url());
    return url.pathname === '/api/orders' && url.searchParams.get('delayed') === 'true'
      && url.searchParams.get('page') === '1';
  });
  await main.getByRole('button', { name: 'Page suivante' }).click();
  assert.equal((await (await nextDelayed).json()).totalElements, dashboardPulse.delayed);
  const filterUrl = url => url.pathname === '/api/orders' && url.searchParams.get('delayed') === 'true';
  await page.route(filterUrl, route => route.abort(), { times: 1 });
  await main.getByRole('button', { name: 'Actualiser' }).click();
  await main.getByRole('button', { name: 'Réessayer' }).click();
  await main.getByRole('button', { name: 'Page précédente' }).waitFor();
  await page.goto(new URL('/app/commandes?delayed=true&reference=INTROUVABLE-161', base).href);
  await main.getByText('Aucune commande en retard pour ces critères', { exact: true }).waitFor();
  await page.goto(new URL('/app/dashboard', base).href);
  await drawn(page);

  const month = page.waitForResponse(item => {
    const url = new URL(item.url());
    return url.pathname === '/api/dashboard/activity' && url.searchParams.get('period') === 'days30' && item.ok();
  });
  await period.selectOption('days30');
  assert.equal(new URL((await month).url()).searchParams.get('period'), 'days30');
  await drawn(page);
  await period.selectOption('custom');
  await main.getByLabel('Début', { exact: true }).fill('2000-01-01');
  await main.getByLabel('Fin', { exact: true }).fill('2000-01-04');
  const empty = response(page, 'activity');
  await main.getByRole('button', { name: 'Appliquer' }).click();
  assert.equal((await (await empty).json()).current.created, 0);
  await main.getByText(/Aucune commande créée/).waitFor();
  await recent.getByRole('link').first().waitFor();
  await snap(page, 'dashboard-periode-vide');

  await page.route('**/api/dashboard/activity?*', route => route.fulfill({ status: 500, json: {} }), { times: 1 });
  const failed = response(page, 'activity', 500);
  const successfulPulse = response(page, 'pulse');
  await main.getByRole('button', { name: 'Actualiser' }).click();
  await Promise.all([failed, successfulPulse]);
  await main.getByRole('button', { name: 'Réessayer l’activité' }).waitFor();
  await recent.getByRole('link').first().waitFor();
  await snap(page, 'dashboard-erreur-partielle');
  const retry = response(page, 'activity');
  await main.getByRole('button', { name: 'Réessayer l’activité' }).click();
  await retry;
  await main.getByText(/Aucune commande créée/).waitFor();

  await recent.getByRole('link').first().click();
  await page.waitForURL(/\/app\/commandes\/\d+/);
  await page.goBack();
  await main.getByRole('link', { name: /^INC-\d+/ }).first().click();
  await page.waitForURL(/\/app\/incidents\/\d+/);
  await page.goBack();
  await main.getByRole('link', { name: 'Nouvelle commande', exact: true }).click();
  await page.waitForURL(/\/app\/commandes\/nouvelle$/);
  assert.deepEqual(errors, []);

  const operator = await login('operations-test');
  await drawn(operator);
  assert.equal(await operator.getByRole('heading', { name: 'Montants des commandes' }).count(), 0);
  assert.equal(await operator.getByRole('link', { name: 'Nouvelle commande', exact: true }).count(), 0);
  const activity = await operator.request.get(new URL('/api/dashboard/activity', base).href);
  assert.equal(activity.status(), 200);
  assert.equal(Object.hasOwn(await activity.json(), 'finance'), false);
  const pulse = await operator.request.get(new URL('/api/dashboard/pulse', base).href);
  assert.equal(pulse.status(), 200);
  assert.ok((await pulse.json()).recentOrders.every(order => !Object.hasOwn(order, 'prix')));
  await snap(operator, 'dashboard-operateur');

  const reader = await login('lecture-test');
  await reader.getByText(/Les indicateurs opérationnels sont réservés/).waitFor();
  assert.equal((await reader.request.get(new URL('/api/dashboard/pulse', base).href)).status(), 403);
} finally {
  await browser.close();
}
