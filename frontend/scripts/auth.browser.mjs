import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const { UI_BASE_URL, E2E_AUTH_USERNAME, E2E_AUTH_PASSWORD } = process.env;
const sessionSeconds = Number(process.env.E2E_AUTH_SESSION_SECONDS);
assert.ok(UI_BASE_URL && E2E_AUTH_USERNAME && E2E_AUTH_PASSWORD && sessionSeconds > 0,
  'Ce scénario doit être lancé par AuthBrowserE2eTests avec une base H2.');

const base = new URL(UI_BASE_URL);
assert.equal(base.hostname, '127.0.0.1');
const screenshots = process.env.UI_SCREENSHOTS_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', failure => errors.push(failure.message));
  const go = path => page.goto(new URL('/app' + path, base).href);
  const heading = name => page.getByRole('heading', { name, exact: true }).waitFor();
  const submit = () => page.getByRole('button', { name: 'Se connecter', exact: true });

  await go('/commandes/42');
  await heading('Connexion');
  assert.equal(new URL(page.url()).searchParams.get('retour'), '/commandes/42');
  for (const [width, height, label] of [[1440, 900, 'desktop'], [768, 1024, 'tablette'], [390, 844, 'mobile']]) {
    await page.setViewportSize({ width, height });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.getByRole('complementary').isVisible(), width >= 700);
    if (screenshots) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(screenshots, 'connexion-' + label + '.png'), animations: 'disabled' });
    }
  }
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () =>
    (await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }))
      .violations.map(({ id }) => id),
  );
  assert.deepEqual(violations, []);
  await page.setViewportSize({ width: 1440, height: 900 });

  await submit().click();
  await page.getByText('Saisissez votre identifiant.', { exact: true }).waitFor();
  const usernameField = page.getByRole('textbox', { name: 'Identifiant' });
  const passwordField = page.getByLabel(/^Mot de passe/);
  await usernameField.fill(E2E_AUTH_USERNAME);
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await page.locator('#login-password[type=text]').waitFor();
  await page.getByRole('button', { name: 'Masquer le mot de passe' }).click();
  await page.locator('#login-password[type=password]').waitFor();
  await passwordField.fill('invalide');
  await submit().click();
  await page.getByText('Identifiant ou mot de passe incorrect.', { exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('#login-password')?.value === '');

  const cookieOrigin = base.origin + '/';
  const before = (await page.context().cookies(cookieOrigin)).find(cookie => cookie.name === 'XSRF-TOKEN');
  await passwordField.fill(E2E_AUTH_PASSWORD);
  await passwordField.press('Enter');
  await heading('Détail de la commande');
  assert.equal(new URL(page.url()).pathname, '/app/commandes/42');

  const cookies = await page.context().cookies(cookieOrigin);
  const session = cookies.find(cookie => cookie.name === 'JSESSIONID');
  const token = cookies.find(cookie => cookie.name === 'XSRF-TOKEN');
  assert.ok(session?.httpOnly);
  assert.equal(session.sameSite, 'Lax');
  assert.ok(token && !token.httpOnly && token.sameSite === 'Lax');
  assert.ok(before && before.value !== token.value);
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  assert.equal(await nav.getByRole('link', { name: 'Commandes', exact: true }).count(), 1);
  assert.equal(await nav.getByRole('link', { name: 'Statistiques' }).count(), 0);
  await page.reload();
  await heading('Détail de la commande');
  await go('/statistiques');
  await heading('Accès refusé');
  const refused = await page.request.get(new URL('/api/statistics/revenue', base).href);
  assert.equal(refused.status(), 403);
  assert.equal((await refused.json()).code, 'ACCESS_DENIED');
  await go('/connexion?retour=' + encodeURIComponent('//autre.example'));
  await heading('Tableau de bord');

  await page.waitForTimeout((sessionSeconds + 1) * 1000);
  await page.reload();
  await heading('Connexion');

  await usernameField.fill(E2E_AUTH_USERNAME);
  await passwordField.fill(E2E_AUTH_PASSWORD);
  await submit().click();
  await heading('Tableau de bord');
  const beforeLogout = await page.context().cookies(cookieOrigin);
  const tokenBeforeLogout = beforeLogout.find(cookie => cookie.name === 'XSRF-TOKEN');
  const sessionBeforeLogout = beforeLogout.find(cookie => cookie.name === 'JSESSIONID');
  assert.ok(sessionBeforeLogout, 'Une session authentifiée doit précéder la déconnexion.');
  await page.getByRole('button', { name: /Menu utilisateur/ }).click();
  const logoutResponse = page.waitForResponse(response =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/auth/logout');
  await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  const loggedOut = await logoutResponse;
  assert.equal(loggedOut.status(), 204);
  const expirationHeaders = (await loggedOut.headersArray())
    .filter(header => header.name.toLowerCase() === 'set-cookie')
    .flatMap(header => header.value.split('\n'));
  for (const name of ['JSESSIONID', 'XSRF-TOKEN']) {
    const expired = expirationHeaders.some(value => {
      const expires = value.match(/(?:^|;)\s*Expires=([^;]+)/i)?.[1];
      return value.startsWith(name + '=') && (
        /(?:^|;)\s*Max-Age=0(?:;|$)/i.test(value) || Boolean(expires && Date.parse(expires) < Date.now())
      );
    });
    assert.ok(expired, 'Le serveur doit expirer le cookie ' + name + ' à la déconnexion.');
  }
  await heading('Connexion');
  const sessionCheck = await browser.newContext();
  try {
    const profile = await sessionCheck.request.get(new URL('/api/auth/me', base).href, {
      headers: { Cookie: 'JSESSIONID=' + sessionBeforeLogout.value },
    });
    assert.equal(profile.status(), 401, 'La session précédente doit être invalide côté serveur.');
    assert.equal((await sessionCheck.request.get(new URL('/api/auth/csrf', base).href)).status(), 204);
    const anonymousToken = (await sessionCheck.cookies(cookieOrigin)).find(cookie => cookie.name === 'XSRF-TOKEN');
    assert.ok(tokenBeforeLogout && anonymousToken && tokenBeforeLogout.value !== anonymousToken.value,
      'Le jeton anonyme doit différer du jeton de la session terminée.');
  } finally {
    await sessionCheck.close();
  }
  await go('/commandes');
  await heading('Connexion');
  assert.equal((await page.request.get(new URL('/api/auth/me', base).href)).status(), 401);
  assert.deepEqual(errors, []);
  console.log('Chromium et Spring/H2 : session, cookies, CSRF, permissions, expiration et déconnexion vérifiés.');
} finally {
  await browser.close();
}
