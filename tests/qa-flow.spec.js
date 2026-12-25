// QA checks of the redesigned flow: back button, interrupted setup, hostile links, midnight and days with two places.
// Tests marked `test.fail` describe a known bug. Once it is fixed, change `test.fail` to `test` in the same commit.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const kit = (...has) => ({ u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has });
const seed = async (page, collections) => { await page.evaluate(c => { localStorage.setItem('workoutlog.collections', JSON.stringify(c)); localStorage.setItem('workoutlog.prefs', '{"main":{"unit":"kg","place":"h"}}'); }, collections); await page.reload(); };
const home = (page, k = kit(), items = ['x-biceps-curl']) => seed(page, { h: { name: 'Home', items, kit: k, at: 1, seen: 99 } });
const log = async page => { await page.tap('#b-x-biceps-curl'); await page.tap('#op1'); await page.tap('#op1'); await page.clock.runFor(7000); };
const openLink = async (page, b) => { await page.goto('about:blank'); await page.goto('./#add=' + Buffer.from(JSON.stringify({ format: 'workout-log-backup', v: 1, ...b })).toString('base64url')); };

/* ---------- known bugs ---------- */

test.fail('going back from a new gym’s exercise list does not lose what was ticked', async ({ page }) => {
  await page.tap('#fg'); await page.tap('#a-x-leg-press'); await page.tap('#a-x-lat-pulldown');
  await page.goBack(); await expect(page.locator('#fg')).toBeVisible();
  // Either offer to keep them, or still have them on the way back in.
  if (await page.locator('#toast button').isVisible()) return;
  await page.tap('#fg'); await expect(page.locator('#saveplace')).toHaveText('Show these 2', { timeout: 1000 });
});

test.fail('looking at a gym’s empty equipment page is not an unsaved change', async ({ page }) => {
  await home(page, null, ['x-leg-press']);
  await page.tap('#editplace'); await page.tap('#e-kit'); await page.tap('#back');
  await expect(page.locator('#rename')).toBeVisible(); await expect(page.locator('#toast')).toBeHidden({ timeout: 500 });
});

test.fail('after a reload during setup, Back does not reopen the setup', async ({ page }) => {
  await home(page);
  await page.tap('#newplace'); await page.fill('#cname', 'Park'); await page.tap('#named'); await expect(page.locator('#kitnext')).toBeVisible();
  await page.reload();
  // Either the setup is still there, or it is gone for good.
  if (await page.locator('.grid').count()) { await page.goBack(); await page.waitForTimeout(300); await expect(page.locator('#cname')).toHaveCount(0); }
});

for (const [what, b] of [
  ['an exercise', { collections: { t: { name: 'Test', items: ['constructor', 'x-leg-press'], kit: kit('bench', 'bench-flat') } } }],
  ['a place', { collections: { constructor: { name: 'Test', items: ['x-leg-press'] } } }],
]) test.fail(`a link that names ${what} “constructor” cannot break the app`, async ({ page }) => {
  await home(page); await openLink(page, b);
  if (await page.locator('#addplace').isVisible()) await page.tap('#addplace');
  await page.reload(); await expect(page.locator('.places')).toBeVisible({ timeout: 1000 });
  expect(errors).toEqual([]);
});

/* ---------- working today, and must stay that way ---------- */

test('a day with two places and a workout past midnight stay sorted', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 23, 50) });
  await seed(page, { h: { name: 'Home', items: ['x-biceps-curl'], kit: kit(), at: 1, seen: 99 }, g: { name: 'Gym', items: ['x-biceps-curl'], kit: null, at: 2 } });
  await log(page); await page.tap('#pl-g'); await expect(page.locator('#today')).toContainText('No sets yet');
  await log(page); await page.tap('#today'); await expect(page.locator('.top')).toContainText('1 set at Gym');
  await page.clock.runFor(15 * 60000); await expect(page.locator('.top')).toContainText('No sets yet');
  await page.tap('#back'); await expect(page.locator('#today')).toContainText('No sets yet'); await log(page);
  await page.tap('#t-history');
  await expect(page.locator('.dh')).toHaveText([/^Today\s*Gym, 1 set/, /Home and Gym, 2 sets/]);
});

test('a set started before midnight and finished after counts for the new day', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 23, 58) }); await home(page);
  await page.tap('#b-x-biceps-curl'); await page.tap('#op1'); await page.clock.runFor(5 * 60000); await page.tap('#op1');
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.includes('day.')))).toEqual(['workoutlog.day.2026-06-02']);
});

test('editing exercises while the bench hides some does not remove the hidden ones', async ({ page }) => {
  const items = ['x-biceps-curl', 'x-incline-dumbbell-press'];
  await home(page, kit('bench', 'bench-flat'), items);
  await expect(page.locator('.box')).toHaveCount(1);
  await page.tap('#editplace'); await page.tap('#e-items'); await page.tap('#a-x-push-up'); await page.tap('#saveplace'); await expect(page.locator('#rename')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage['workoutlog.collections']).h.items)).toEqual([...items, 'x-push-up']);
});

test('quick repeated taps on Save make one place, and on Back stop at the main screen', async ({ page }) => {
  const mash = async id => { const b = await page.locator(id).boundingBox(); for (let i = 0; i < 3; i++) await page.touchscreen.tap(b.x + 30, b.y + 20); };
  await page.tap('#fg'); await page.tap('#a-x-leg-press'); await mash('#saveplace');
  await expect(page.locator('.places button')).toHaveText(['Gym', '+']);
  await page.tap('#editplace'); await page.tap('#e-items'); await mash('#back');
  await expect(page.locator('.grid')).toBeVisible();
});
