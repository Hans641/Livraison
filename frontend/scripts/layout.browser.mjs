import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = process.env.UI_BASE_URL ?? 'http://127.0.0.1:4200';
const screenshots = process.env.UI_SCREENSHOTS_DIR;
if (screenshots) await mkdir(screenshots, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});
const errors = [];

async function createPage(options, initialRole) {
  const page = await browser.newPage(options);
  const session = { role: initialRole, logoutRequests: 0 };
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) {
      errors.push(message.text());
    }
  });

  // Fixtures du transport de test. Les routes, le guard et AuthService restent ceux de l’application.
  await page.route('**/api/auth/me', route =>
    session.role ? route.fulfill({ json: { id: 1, username: 'operateur.test', role: session.role } })
      : route.fulfill({ status: 401, json: { message: 'Session absente' } }),
  );
  await page.route('**/api/auth/csrf', route => route.fulfill({ status: 204 }));
  await page.route('**/api/auth/logout', route => {
    assert.equal(route.request().method(), 'POST');
    session.logoutRequests++;
    session.role = null;
    return route.fulfill({ status: 204 });
  });
  return { page, session };
}

async function goto(page, path, heading) {
  await page.goto(new URL(path, base).href);
  await page.getByRole('heading', { name: heading, exact: true }).waitFor();
}

async function snap(page, filename) {
  if (!screenshots) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(screenshots, filename), animations: 'disabled' });
}

async function axeCheck(page, label) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () =>
    (await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } }))
      .violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })),
  );
  assert.deepEqual(violations, [], label);
}

async function noOverflow(page, width, height) {
  const size = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
  assert.equal(size.viewport, width);
  assert.equal(size.document, width, 'Débordement horizontal en ' + width + ' × ' + height);
}

try {
  const { page, session } = await createPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, 'OPERATOR');
  await goto(page, '/', 'Tableau de bord');
  const nav = page.getByRole('navigation', { name: 'Navigation principale', exact: true });
  assert.equal(new URL(page.url()).pathname, '/dashboard');
  assert.equal(await page.title(), 'Tableau de bord');
  assert.equal(await nav.getByRole('link').count(), 6);
  assert.equal(await nav.getByRole('link', { name: 'Livreurs' }).count(), 1);
  assert.equal(await nav.getByRole('link', { name: 'Statistiques' }).count(), 0);
  assert.equal(await nav.getByRole('link', { name: 'Vue d’ensemble' }).getAttribute('aria-current'), 'location');
  assert.equal(await page.locator('.shell-sidebar').evaluate(el => el.getBoundingClientRect().width), 232);
  assert.equal(await page.locator('.shell-header').evaluate(el => el.getBoundingClientRect().height), 60);

  await snap(page, '01-sidebar-developpee.png');
  await page.keyboard.press('Tab');
  await page.getByRole('link', { name: 'Aller au contenu principal' }).press('Enter');
  assert.equal(await page.getByRole('main').evaluate(el => el === document.activeElement), true);

  await axeCheck(page, 'bureau clair');

  await page.getByRole('button', { name: 'Réduire la barre latérale' }).click();
  await page.locator('.shell-frame.shell-compact').waitFor();
  assert.equal(await page.locator('.shell-sidebar').evaluate(el => el.getBoundingClientRect().width), 70);
  await page.reload();
  await page.getByRole('button', { name: 'Développer la barre latérale' }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem('livraison.ui.sidebar')), 'collapsed');
  const orders = nav.getByRole('link', { name: 'Commandes', exact: true });
  await orders.focus();
  await page.locator('.shell-link-hint').filter({ hasText: 'Commandes' }).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.shell-link-hint').waitFor({ state: 'hidden' });
  await snap(page, '02-sidebar-reduite.png');
  await page.getByRole('button', { name: 'Développer la barre latérale' }).click();

  await goto(page, '/commandes/42', 'Détail de la commande');
  assert.equal(await page.title(), 'Détail de la commande');
  assert.equal(await page.locator('.shell-header-title').textContent(), 'Détail de la commande');
  assert.equal(await orders.getAttribute('aria-current'), 'location');
  const breadcrumbs = page.getByRole('navigation', { name: 'Fil d’Ariane' });
  assert.deepEqual(await breadcrumbs.getByRole('link').allTextContents(), ['Accueil', 'Commandes']);
  assert.equal(await breadcrumbs.locator('[aria-current=page]').textContent(), 'Détail de la commande');
  await snap(page, '03-navigation-active.png');
  await breadcrumbs.getByRole('link', { name: 'Commandes', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/commandes');
  await page.getByRole('heading', { name: 'Commandes', exact: true }).waitFor();
  await page.waitForFunction(() => document.title === 'Commandes');

  const account = page.getByRole('button', { name: /Menu utilisateur.*operateur\.test.*Opérateur/ });
  await account.focus();
  await page.keyboard.press('Enter');
  const userMenu = page.getByRole('menu', { name: /Menu utilisateur/ });
  await userMenu.waitFor();
  await snap(page, '04-menu-utilisateur.png');
  await page.keyboard.press('Escape');
  await userMenu.waitFor({ state: 'hidden' });
  assert.equal(await account.evaluate(el => el === document.activeElement), true);
  await account.click();
  await userMenu.getByRole('menuitem', { name: 'Activer le thème sombre' }).click();
  await page.locator('html[data-theme=dark]').waitFor();
  await page.reload();
  await page.locator('html[data-theme=dark]').waitFor();
  await account.waitFor();
  await snap(page, '07-theme-sombre.png');
  await axeCheck(page, 'bureau sombre');
  await account.click();
  await userMenu.waitFor();
  await userMenu.getByRole('menuitem', { name: 'Activer le thème clair' }).waitFor();
  await page.keyboard.press('Escape');
  await userMenu.waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).sort()), ['livraison.ui.sidebar', 'livraison.ui.theme']);

  await goto(page, '/livreurs/42/modifier', 'Accès refusé');
  assert.equal(await nav.count(), 0);
  session.role = 'MANAGER';
  await goto(page, '/livreurs/42/modifier', 'Modifier le livreur');
  assert.equal(await nav.getByRole('link', { name: 'Livreurs' }).getAttribute('aria-current'), 'location');
  assert.equal(await nav.getByRole('link', { name: 'Statistiques' }).count(), 1);
  await goto(page, '/commandes/nouvelle', 'Nouvelle commande');
  assert.equal(await orders.getAttribute('aria-current'), 'location');

  const { page: responsive } = await createPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' }, 'USER');
  await goto(responsive, '/dashboard', 'Tableau de bord');
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1024, 768], [768, 1024]]) {
    await responsive.setViewportSize({ width, height });
    await responsive.getByRole('button', { name: width < 1280 ? 'Développer la barre latérale' : 'Réduire la barre latérale' }).waitFor();
    await noOverflow(responsive, width, height);
  }
  assert.equal(await responsive.locator('.shell-frame').evaluate(el => getComputedStyle(el).transitionDuration), '0s');

  const { page: mobile } = await createPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  }, 'OPERATOR');
  await goto(mobile, '/dashboard', 'Tableau de bord');
  await noOverflow(mobile, 390, 844);
  const openNavigation = mobile.getByRole('button', { name: 'Ouvrir la navigation' });
  await openNavigation.waitFor();
  assert.equal(await mobile.getByRole('complementary', { name: 'Barre latérale' }).count(), 0);
  assert.ok(await openNavigation.evaluate(el => el.getBoundingClientRect().height) >= 44);
  await snap(mobile, '06-mobile-fermee.png');
  await openNavigation.focus();
  await mobile.keyboard.press('Enter');
  const drawer = mobile.getByRole('dialog', { name: 'Navigation', exact: true });
  await drawer.waitFor();
  assert.equal(await mobile.locator('main').evaluate(el => getComputedStyle(el).overflowY), 'hidden');
  await snap(mobile, '05-mobile-ouverte.png');
  await axeCheck(mobile, 'drawer mobile');
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await mobile.keyboard.press(key);
    assert.equal(await drawer.evaluate(el => el.contains(document.activeElement)), true);
  }

  await mobile.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden' });
  await mobile.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Ouvrir la navigation');
  await openNavigation.click();
  await drawer.getByRole('link', { name: 'Suivi des livraisons', exact: true }).click();
  await drawer.waitFor({ state: 'hidden' });
  await mobile.getByRole('heading', { name: 'Suivi des livraisons', exact: true }).waitFor();
  assert.equal(await openNavigation.getAttribute('aria-expanded'), 'false');
  await mobile.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Ouvrir la navigation');

  await page.getByRole('button', { name: /Menu utilisateur/ }).click();
  await userMenu.getByRole('menuitem', { name: 'Se déconnecter' }).click();
  await page.getByRole('heading', { name: 'Connexion', exact: true }).waitFor();
  assert.equal(session.logoutRequests, 1);
  assert.equal(await nav.count(), 0);
  await goto(page, '/dashboard', 'Connexion');
  assert.equal(new URL(page.url()).searchParams.get('retour'), '/dashboard');
  await goto(page, '/page-absente', 'Page introuvable');
  assert.equal(await nav.count(), 0);
  assert.deepEqual(errors, []);
  console.log('Layout vérifié : six dimensions, sidebar persistante, droits, routing, drawer, menus, thèmes et axe WCAG AA.');
} finally {
  await browser.close();
}
