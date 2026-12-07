import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import axe from 'axe-core';
import { chromium } from 'playwright-core';

const base = process.env.UI_BASE_URL ?? 'http://127.0.0.1:4200';
const screenshots = process.env.UI_SCREENSHOTS_DIR;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  chromiumSandbox: process.env.CHROMIUM_NO_SANDBOX !== '1',
});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1024 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  async function openCatalog(target) {
    await target.unroute('**/api/auth/me');
    await target.route('**/api/auth/me', route => route.fulfill({
      status: 401, json: { code: 'SESSION_REQUIRED' },
    }));
    await target.goto(new URL('/design-system', base).href);
    await target.getByRole('heading', { name: 'Design system', exact: true }).waitFor();
    await target.evaluate(() => document.fonts.ready);
  }

  await openCatalog(page);
  await page.getByRole('link', { name: 'Fondations', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/design-system' && url.hash === '#fondations');
  const headings = await page.locator('.catalog-board h2').allTextContents();
  assert.deepEqual(headings.slice(0, 4), ['Palette chromatique', 'Typographie', 'Boutons', 'Badges de statut']);
  assert.equal(await page.locator('ui-status-badge').first().textContent().then(text => text.trim()), 'Créée');
  assert.equal(await page.locator('.ui-badge[data-tone="success"]').count() > 0, true);

  for (const width of [1920, 1440, 1366, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(overflow, false, 'Débordement de page à ' + width);
  }
  assert.equal(await page.locator('.ui-table-scroll').evaluate(el => el.scrollWidth > el.clientWidth), true);
  await page.setViewportSize({ width: 1440, height: 1024 });

  const load = page.getByRole('button', { name: 'Chargement', exact: true });
  await load.click();
  await page.locator('button[aria-busy="true"]:disabled').waitFor();
  assert.equal(await load.isDisabled(), true);
  assert.equal(await load.getAttribute('aria-busy'), 'true');
  await page.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
  assert.equal(await page.getByRole('button', { name: 'Désactivé' }).isDisabled(), true);

  const modalTrigger = page.getByRole('button', { name: 'Ouvrir la modale' });
  await modalTrigger.focus();
  await page.keyboard.press('Enter');
  const modal = page.getByRole('dialog', { name: 'Aperçu de commande' });
  await modal.waitFor();
  assert.equal(await modal.getAttribute('aria-modal'), 'true');
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    assert.equal(await modal.evaluate(el => el.contains(document.activeElement)), true);
  }
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Ouvrir la modale');

  await page.getByRole('button', { name: 'Ouvrir le panneau' }).click();
  const drawer = page.getByRole('dialog', { name: 'Filtres' });
  await drawer.waitFor();
  assert.equal(await drawer.locator('.ui-drawer-panel').count(), 1);
  await page.mouse.click(10, 10);
  await drawer.waitFor({ state: 'hidden' });

  const menuTrigger = page.getByRole('button', { name: 'Actions', exact: true });
  await menuTrigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Actions' });
  await menu.waitFor();
  await page.keyboard.press('ArrowDown');
  assert.equal(await menu.getByRole('menuitem', { name: 'Préférences' }).evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  assert.equal(await menuTrigger.evaluate(el => el === document.activeElement), true);
  await menuTrigger.click();
  await page.getByRole('menuitem', { name: 'Retirer l’exemple' }).click();
  const confirm = page.getByRole('dialog', { name: 'Retirer cet exemple ?' });
  await confirm.getByRole('button', { name: 'Confirmer', exact: true }).click();
  const toaster = page.getByRole('region', { name: 'Notifications' });
  await toaster.getByText('Confirmation reçue', { exact: true }).waitFor();
  await toaster.getByRole('button', { name: 'Fermer la notification : Confirmation reçue' }).click();
  await toaster.getByText('Confirmation reçue', { exact: true }).waitFor({ state: 'hidden' });

  const tipTrigger = page.getByRole('button', { name: 'Infobulle' });
  await tipTrigger.focus();
  const tip = page.getByRole('tooltip');
  await tip.waitFor();
  await page.keyboard.press('Escape');
  await tip.waitFor({ state: 'hidden' });

  const table = page.getByRole('table', { name: 'Commandes fictives' });
  await table.getByRole('button', { name: 'Montant' }).click();
  await table.locator('th[aria-sort=ascending]').waitFor();
  assert.equal(await table.getByRole('columnheader', { name: 'Montant' }).getAttribute('aria-sort'), 'ascending');
  const firstRow = table.getByRole('row').nth(1);
  assert.match(await firstRow.textContent(), /16\s*000/);
  await firstRow.getByRole('checkbox').check();
  await table.locator('thead input:indeterminate').waitFor();
  await table.getByRole('checkbox').first().check();
  assert.equal(await firstRow.getByRole('checkbox').isChecked(), true);
  await page.getByRole('button', { name: 'Page suivante' }).click();
  await page.locator('button[aria-label="Page 2"][aria-current=page]').waitFor();
  await page.getByLabel('Par page').selectOption('10');
  await page.locator('button[aria-label="Page 1"][aria-current=page]').waitFor();
  await page.getByLabel('État du tableau').selectOption('empty');
  await table.getByText('Aucun résultat').waitFor();
  await page.getByLabel('État du tableau').selectOption('error');
  await table.getByRole('button', { name: 'Réessayer' }).click();
  await table.locator('tbody tr:nth-child(10)').waitFor();
  assert.equal(await table.getByRole('row').count(), 11);

  const email = page.getByRole('textbox', { name: 'Adresse e-mail' });
  assert.equal(await email.getAttribute('id'), 'example-email');
  assert.equal(await email.getAttribute('aria-describedby'), 'example-email-hint');
  await page.getByRole('button', { name: 'Vérifier le formulaire' }).click();
  await page.locator('#example-email[aria-invalid=true]').waitFor();
  assert.match(await email.getAttribute('aria-describedby'), /example-email-error/);
  await email.fill('contact@exemple.test');
  await page.getByRole('button', { name: 'Vérifier le formulaire' }).click();
  await page.locator('#example-email:not([aria-invalid])').waitFor();
  await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
  await page.locator('#example-password[type=text]').waitFor();
  await page.getByRole('switch', { name: 'Notifications' }).uncheck();
  await page.getByRole('radio', { name: 'Express' }).check();

  const description = page.getByRole('tab', { name: 'Description' });
  await description.focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('tab', { name: 'Activité', selected: true }).waitFor();

  await openCatalog(page);
  await page.addScriptTag({ content: axe.source });
  const audit = await page.evaluate(async () => {
    const result = await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
    return result.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }));
  });
  assert.deepEqual(audit, []);
  assert.deepEqual(errors, []);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 1120 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await openCatalog(mobile);
  await mobile.addScriptTag({ content: axe.source });
  assert.deepEqual(await mobile.evaluate(async () => {
    const { violations } = await axe.run({ runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
    return violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }));
  }), []);
  const mobileStyles = await mobile.evaluate(() => ({
    height: document.querySelector('button.ui-button').getBoundingClientRect().height,
    animation: getComputedStyle(document.querySelector('.ui-spinner')).animationName,
  }));
  assert.ok(mobileStyles.height >= 44);
  assert.equal(mobileStyles.animation, 'none');

  if (process.env.UI_PRODUCTION_URL) {
    const production = await browser.newPage();
    await production.goto(new URL('/design-system', process.env.UI_PRODUCTION_URL).href);
    await production.getByRole('heading', { name: 'Page introuvable' }).waitFor();
    assert.equal(await production.locator('.catalog').count(), 0);
    await production.route('**/api/auth/me', route =>
      route.fulfill({ status: 401, json: { message: 'Session absente' } }),
    );
    await production.goto(new URL('/dashboard', process.env.UI_PRODUCTION_URL).href);
    await production.waitForURL(url => url.pathname === '/connexion' && url.searchParams.get('retour') === '/dashboard');
    await production.getByRole('heading', { name: 'Connexion', exact: true }).waitFor();
  }

  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: join(screenshots, 'desktop.png'), fullPage: true, animations: 'disabled' });
    await mobile.screenshot({ path: join(screenshots, 'mobile.png'), fullPage: true, animations: 'disabled' });
  }
  console.log('Catalogue vérifié : six largeurs, interactions, clavier, focus, mouvement réduit et axe WCAG 2.2 AA.');
} finally {
  await browser.close();
}
