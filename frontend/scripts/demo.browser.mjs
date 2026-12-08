import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const base = new URL(process.env.UI_BASE_URL);
assert.equal(base.hostname, '127.0.0.1');
assert.ok(process.env.DEMO_BROWSER_PASSWORD_BASE);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});
try {
  for (const role of ['ADMIN', 'MANAGER', 'OPERATOR', 'USER']) {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    if (role === 'ADMIN') {
      await page.route('**/app/connexion', async route => {
        const response = await route.fetch();
        const html = await response.text();
        await route.fulfill({ response, body: html.replace('<head>',
          '<head><meta name="livraison-environment" content="demo">') });
      }, { times: 1 });
    }
    await page.goto(new URL('/app/connexion', base).href);
    if (role === 'ADMIN') await page.getByText('Démonstration · données synthétiques').waitFor();
    await page.getByRole('textbox', { name: 'Identifiant' }).fill('demo-' + role.toLowerCase());
    await page.getByLabel(/^Mot de passe/).fill(process.env.DEMO_BROWSER_PASSWORD_BASE + '-' + role);
    await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await page.getByRole('heading', { name: 'Tableau de bord', exact: true }).waitFor();
    const user = await (await page.request.get(new URL('/api/auth/me', base).href)).json();
    assert.equal(user.role, role);
    const manager = role === 'ADMIN' || role === 'MANAGER';
    const exportResponse = await page.request.get(new URL('/api/statistics/analytics/export', base).href);
    assert.equal(exportResponse.status(), manager ? 200 : 403);
    if (manager) assert.match(exportResponse.headers()['content-type'], /text\/csv/);
    if (role !== 'USER') {
      await page.getByRole('heading', { name: 'Commandes récentes' }).waitFor();
      const pulse = await (await page.request.get(new URL('/api/dashboard/pulse', base).href)).json();
      assert.equal(pulse.clients, 150);
      assert.equal(pulse.recentOrders.length, 5);
    }
    if (role === 'ADMIN') {
      for (const [route, heading] of [
        ['commandes', 'Commandes'], ['livreurs', 'Livreurs'], ['clients', 'Clients'],
        ['suivi', 'Suivi des livraisons'], ['incidents', 'Incidents'], ['statistiques', 'Statistiques'],
      ]) {
        await page.goto(new URL('/app/' + route, base).href);
        await page.getByRole('main').getByRole('heading', { name: heading, exact: true }).waitFor();
      }
      const list = await (await page.request.get(new URL('/api/orders', base).href)).json();
      assert.equal(list.totalElements, 1200);
      await page.goto(new URL('/app/commandes/' + list.content[0].id, base).href);
      await page.getByRole('heading', { name: list.content[0].numero, exact: true }).waitFor();
    }
    await page.close();
  }
} finally {
  await browser.close();
}
