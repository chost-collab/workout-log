// QA checks of the factory reset and total lifted: careless taps, a second window, and a mixed workout added up by hand.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 6, 1, 10).getTime();
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const chest = 'x-chest-press-machine';
// log: [[exercise, kg, reps], ...], all from an hour ago
const seed = async (page, log) => {
  const day = Object.fromEntries(log.map(([ex, w, r], i) => ['s' + i, { p: 'g', ex, n: ex, w, r, u: 'kg', t: NOW - 36e5 + i * 1e3 }]));
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { g: { name: 'Gym', items: [chest], kit: null, at: 1 } }, prefs: { main: { unit: 'kg', place: 'g' } }, 'day.2026-07-01': day }); await page.reload();
};
const saved = page => page.evaluate(() => JSON.stringify(localStorage));

test('tapping Factory reset many times quickly does not erase anything', async ({ page }) => {
  await seed(page, [[chest, 40, 10]]); const before = await saved(page); await page.tap('#t-settings'); await page.evaluate(() => scrollTo(0, 9999)); const b = await page.locator('#reset').boundingBox();
  for (let i = 0; i < 6; i++) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('h1')).toHaveText('Erase everything?'); expect(await saved(page)).toBe(before);
});

test('erasing with the app open in a second window, midway through a set, brings nothing back', async ({ page, context }) => {
  await seed(page, [[chest, 40, 10]]); const other = await context.newPage(); await other.goto('./'); await other.tap('#go-g'); await other.tap('#b-' + chest); await other.tap('#setgo');
  await page.bringToFront(); await page.tap('#t-settings'); await page.tap('#reset'); await page.waitForTimeout(900); await page.tap('#erase'); await expect(page.locator('#erased')).toBeVisible();
  await expect(other.locator('h1')).toHaveText('Where do you train?'); await other.close(); await page.reload(); await expect(page.locator('h1')).toHaveText('Where do you train?');
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('workoutlog.') && localStorage[k] !== '{}' && k !== 'workoutlog.prefs'))).toEqual([]);
});

test('a mixed workout adds up as it would by hand', async ({ page }) => {
  // 40x10 on a machine, two 10 kg dumbbells x12, one 15 kg goblet x8, 10 kg x10 each side, then three that don't count
  await seed(page, [[chest, 40, 10], ['x-biceps-curl', 10, 12], ['x-goblet-squat', 15, 8], ['x-dumbbell-row', 10, 10], ['x-push-up', 0, 20], ['x-assisted-pull-up', 30, 10], ['u-sled-push', 50, 10]]);
  await page.tap('#t-progress'); await expect(page.locator('#liftkg')).toHaveText('960 kg lifted this week'); await expect(page.locator('#liftwords')).toHaveText('About 2 grand pianos');
});
