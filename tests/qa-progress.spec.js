// QA checks of the Progress page and of the weights set for each machine.
// Tests marked `test.fail` describe a known bug. Once it is fixed, change `test.fail` to `test` in the same commit.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 5, 30, 10).getTime(), DAY = 864e5;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const chest = 'x-chest-press-machine', curl = 'x-hammer-curl';
const gym = { name: 'Gym', items: [chest, curl, 'x-push-up'], kit: null, at: 1 };
// log: [[days ago, exercise, kg, reps...], ...]
const seed = async (page, log, more = {}) => {
  const days = {}; for (const [ago, ex, w, ...reps] of log) reps.forEach((r, j) => { const t = NOW - ago * DAY + j * 1e3, d = new Date(t), k = `day.${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; (days[k] ??= {})[ex.slice(2) + j] = { p: 'g', ex, n: ex, w, r, u: 'kg', t }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { g: gym }, prefs: { main: { unit: 'kg', place: 'g' } }, ...days, ...more }); await page.reload();
};
const gaps = page => page.evaluate(() => JSON.parse(localStorage.getItem('workoutlog.collections')).g.gaps);
const openGaps = async page => { await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#b-' + chest); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#gp'); };

/* ---------- found and fixed ---------- */

test('doing more reps each time past 15 is not called stuck', async ({ page }) => {
  await seed(page, [[36, curl, 15, 15], [29, curl, 15, 16], [22, curl, 15, 17], [15, curl, 15, 18], [8, curl, 15, 19]]);
  await page.tap('#t-progress'); await expect(page.locator('#l-' + curl)).toBeVisible(); await expect(page.locator('#st-' + curl)).toHaveCount(0, { timeout: 1000 });
});

test('more reps than ever at the same weight is a personal best, also past 15', async ({ page }) => {
  await seed(page, [[5, curl, 10, 16]]); await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#b-' + curl); await page.tap('#setgo'); await page.tap('#ot'); await page.fill('#vr', '18'); await page.tap('#logother'); await page.tap('#finish');
  await expect(page.locator('#done')).toBeVisible(); await expect(page.locator('#newbest')).toContainText('10 kg × 18', { timeout: 1000 });
});

test('a muscle that was trained a little does not say Nothing yet', async ({ page }) => {
  await seed(page, [[10, chest, 40, 10]]); await page.tap('#t-progress'); await page.tap('#sp-28'); await page.tap('#aslist'); await page.tap('#mr-triceps');
  await expect(page.locator('#mpart')).toContainText('1 set in 4 weeks'); await expect(page.locator('#mpart')).not.toContainText('Nothing yet', { timeout: 1000 });
});

test('looking at a machine’s weights in lb and saving does not change them', async ({ page }) => {
  const m = { min: 2.5, gap: 2.5, bands: [{ from: 40, gap: 5 }], u: 'kg' };
  await seed(page, [[10, chest, 40, 10]], { collections: { g: { ...gym, gaps: { [chest]: m } } }, prefs: { main: { unit: 'lb', place: 'g' } } });
  await openGaps(page); await page.tap('#savegaps'); await expect(page.locator('dialog')).toBeHidden(); expect(await gaps(page)).toEqual({ [chest]: m });
});

/* ---------- working today, and must stay that way ---------- */

test('a plan can be made and started from Progress', async ({ page }) => {
  await seed(page, [[10, chest, 40, 10]]); await page.tap('#t-progress'); await page.tap('.man >> nth=0 >> [data-k=chest]'); await page.tap('#mp-g'); await page.waitForTimeout(900);
  await page.tap('#makeplan'); await page.waitForTimeout(900); await page.tap('#startplan'); await expect(page.locator('h1')).toHaveText('Where do you want to start?'); await page.waitForTimeout(900);
  await page.tap('.rec'); await expect(page.locator('#today')).toContainText('Your plan 0 of');
});

test('weights typed with a comma or a unit are understood, with every change of gap', async ({ page }) => {
  await seed(page, [[10, chest, 40, 10]]); await openGaps(page); await page.fill('#gx-gap', '5 kg'); await page.fill('#gx-min', '2,5kg');
  for (const [i, from, every] of [[0, '52,5', '10'], [1, '72.5', '15']]) { await page.tap('#addband'); await page.fill('#gx-from-' + i, from); await page.fill('#gx-every-' + i, every); }
  await page.tap('#savegaps'); expect(await gaps(page)).toEqual({ [chest]: { min: 2.5, gap: 5, bands: [{ from: 52.5, gap: 10 }, { from: 72.5, gap: 15 }], u: 'kg' } });
});

test('Progress opens with three years of workouts', async ({ page }) => {
  const log = []; for (let i = 0; i < 400; i++) log.push([(400 - i) * 2.7, i % 2 ? chest : curl, 10 + Math.floor(i / 20), 10, 10, 9]);
  await seed(page, log); await page.tap('#t-progress'); await page.tap('#l-' + chest); await expect(page.locator('.tiles')).toContainText('Heaviest29 kg'); await expect(page.locator('.wk tbody tr')).toHaveCount(30);
  await page.tap('#more'); expect(await page.locator('.wk tbody tr').count()).toBeGreaterThan(30);
});
