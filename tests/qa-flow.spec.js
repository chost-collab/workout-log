// QA checks of the redesigned flow: back button, interrupted setup, hostile links, midnight and days with two places.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const kit = (...has) => ({ u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has });
const seed = async (page, collections) => { await page.evaluate(c => { localStorage.setItem('workoutlog.collections', JSON.stringify(c)); localStorage.setItem('workoutlog.prefs', '{"main":{"unit":"kg","place":"h"}}'); }, collections); await page.reload(); };
const home = (page, k = kit(), items = ['x-biceps-curl']) => seed(page, { h: { name: 'Home', items, kit: k, at: 1, seen: 99 } });
const go = async (page, name) => { await toPlace(page, name); await page.tap('[data-a=start]'); };
const finish = async page => { await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter'); await page.waitForSelector('#first'); };
const log = async page => { await page.tap('#b-x-biceps-curl'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); await page.clock.runFor(7000); };
const openLink = async (page, b) => { await page.goto('about:blank'); await page.goto('./#add=' + Buffer.from(JSON.stringify({ format: 'workout-log-backup', v: 1, ...b })).toString('base64url')); };

/* ---------- bugs that were fixed ---------- */

test('going back from a new gym’s exercise list does not lose what was ticked', async ({ page }) => {
  await page.tap('#fg'); await page.tap('#a-x-leg-press'); await page.tap('#a-x-lat-pulldown');
  await page.goBack(); await expect(page.locator('#fg')).toBeVisible();
  // Either offer to keep them, or still have them on the way back in.
  if (await page.locator('#toast button').isVisible()) return;
  await page.tap('#fg'); await expect(page.locator('#saveplace')).toHaveText('Save with 2', { timeout: 1000 });
});

test('looking at a gym’s empty equipment page is not an unsaved change', async ({ page }) => {
  await home(page, null, ['x-leg-press']);
  await page.tap('[data-a=editplace]'); await page.tap('#e-kit'); await page.tap('#back');
  await expect(page.locator('#rename')).toBeVisible(); await expect(page.locator('#toast')).toBeHidden({ timeout: 500 });
});

test('after a reload during setup, Back does not reopen the setup', async ({ page }) => {
  await home(page);
  await page.tap('#newplace'); await page.fill('#cname', 'Park'); await page.tap('#named'); await expect(page.locator('#kitnext')).toBeVisible();
  await page.reload();
  // Either the setup is still there, or it is gone for good.
  if (await page.locator('#first').count()) { await page.goBack(); await page.waitForTimeout(300); await expect(page.locator('#cname')).toHaveCount(0); }
});

for (const [what, b] of [
  ['an exercise', { collections: { t: { name: 'Test', items: ['constructor', 'x-leg-press'], kit: kit('bench', 'bench-flat') } } }],
  ['a place', { collections: { constructor: { name: 'Test', items: ['x-leg-press'] } } }],
]) test(`a link that names ${what} “constructor” cannot break the app`, async ({ page }) => {
  await home(page); await openLink(page, b);
  if (await page.locator('#addplace').isVisible()) await page.tap('#addplace');
  await page.reload(); await expect(page.locator('#first')).toBeVisible({ timeout: 1000 });
  expect(errors).toEqual([]);
});

/* ---------- working today, and must stay that way ---------- */

test('a day with two places and a workout past midnight stay sorted', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 23, 50) });
  await seed(page, { h: { name: 'Home', items: ['x-biceps-curl'], kit: kit(), at: 1, seen: 99 }, g: { name: 'Gym', items: ['x-biceps-curl'], kit: null, at: 2 } });
  await go(page, 'Home'); await log(page); await finish(page); await go(page, 'Gym'); await expect(page.locator('#today')).toContainText('No sets yet');
  await log(page); await page.clock.runFor(15 * 60000); await log(page);
  await page.tap('#today'); await expect(page.locator('.top')).toContainText(/Gym workout\s*15 min, 2 sets, 1 exercise/);
  await page.tap('#done'); await page.press('#edone', 'Enter'); await page.tap('#t-history');
  await expect(page.locator('.dh')).toHaveText([/^Mon.*Gym, 2 sets, 15 min/, /^Mon.*Home, 1 set/]);
});

test('a set stopped before midnight counts for that day, even if its weight is picked after', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 23, 58) }); await home(page); await go(page, 'Home');
  await page.tap('#b-x-biceps-curl'); await page.tap('#setgo'); await page.tap('#op1'); await page.clock.runFor(5 * 60000); await page.tap('#op1');
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('day.')))).toEqual(['workoutlog.day.2026-06-01']);
});

test('editing exercises while the bench hides some does not remove the hidden ones', async ({ page }) => {
  const items = ['x-biceps-curl', 'x-incline-dumbbell-press'];
  await home(page, kit('bench', 'bench-flat'), items);
  await expect(page.locator('.setup')).toContainText('1 exercise');
  await page.tap('[data-a=editplace]'); await page.tap('#e-items'); await page.tap('#a-x-push-up'); await page.tap('#saveplace'); await expect(page.locator('#rename')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage['workoutlog.collections']).h.items)).toEqual([...items, 'x-push-up']);
});

test('quick repeated taps on Save make one place, and on Back stop at the main screen', async ({ page }) => {
  const mash = async id => { const b = await page.locator(id).boundingBox(); for (let i = 0; i < 3; i++) await page.touchscreen.tap(b.x + 30, b.y + 20); };
  await page.tap('#fg'); await page.tap('#a-x-leg-press'); await mash('#saveplace');
  await expect(page.locator('.places [aria-pressed]')).toHaveText(['Gym']);
  await page.tap('[data-a=editplace]'); await page.tap('#e-items'); await mash('#back');
  await expect(page.locator('#first')).toBeVisible();
});

test('a half-finished setup survives a reload, and can be picked up after leaving', async ({ page }) => {
  await page.tap('#fg'); await page.tap('#a-x-leg-press'); await page.reload();
  await expect(page.locator('#saveplace')).toHaveText('Save with 1');
  await page.tap('#back'); await expect(page.locator('#fg')).toBeVisible(); await page.tap('#toast button');
  await page.tap('#a-x-leg-curl'); await page.tap('#saveplace'); await go(page, 'Gym');
  await expect(page.locator('.box')).toHaveCount(2);
  expect(await page.evaluate(() => [history.state?.d || 0, sessionStorage.length])).toEqual([0, 0]);
});

test('a weight typed but not added is offered when leaving', async ({ page }) => {
  await home(page); await page.tap('[data-a=editplace]'); await page.tap('#e-kit'); await page.tap('#ko-dumbbell'); await page.fill('#kit-dumbbell', '20');
  await page.tap('#back'); await page.tap('#toast button');
  await expect(page.locator('#e-kit')).toContainText('1, 4.5, 10, 15, 20 kg');
});

test('the rest time carries on past midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 23, 59) }); await home(page); await go(page, 'Home'); await log(page);
  await page.clock.runFor(2 * 60000);
  await expect(page.locator('#resting')).toContainText(/^\+0:[34]\d ?Rest over/);
});

test('a backup with odd names in its sets loads safely', async ({ page }) => {
  await home(page); await page.tap('#t-settings');
  const day = { a: { ex: 'constructor', p: 'constructor', w: 5, r: 5, t: 1 }, b: { ex: 'x-leg-press', p: 'constructor', w: 5, r: 5, t: 2 } };
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'workout-log-backup', v: 1, days: { '2026-01-02': day } })) });
  await page.tap('#restore'); await page.tap('#t-history'); await expect(page.locator('.dh small')).toHaveText('1 set ›');
  await page.tap('#by-ex'); await expect(page.locator('.row')).toHaveCount(1);
});
