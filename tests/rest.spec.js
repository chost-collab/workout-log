// The rest timer, the week on History and the body weight log.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 5, 5, 10).getTime(), DAY = 864e5; // a Friday
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const C = 'x-chest-press-machine', L = 'x-lat-pulldown', H = 'x-leg-press', D = 'u-dumbbell-bench-press';
const seed = async (page, log = [], more = {}) => {
  const days = {}; log.forEach(([ago, ex, w, r], i) => { const t = NOW - ago * DAY - 36e5 + i * 1e3, d = new Date(t), k = 'day.' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, 0) + '-' + String(d.getDate()).padStart(2, 0); (days[k] ??= {})['s' + i] = { t, ex, w, r, u: 'kg', p: 'g', n: 'x' }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { g: { name: 'Gym', items: [C, L, H, D], kit: null, at: 1 } }, prefs: { main: { unit: 'kg', place: 'g' } }, ...days, ...more });
  await page.reload();
};
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const calm = page => page.waitForTimeout(900), tap = async (page, s) => { await page.tap(s); await calm(page); };
const log = async page => { await page.tap('#b-' + C); await page.tap('#op1'); await tap(page, '#op1'); };
const bar = page => page.locator('#resting'), left = page => page.locator('#restleft');

/* ---------- rest timer ---------- */
// Rest is picked on the first screen, behind its button.
const rest = async (page, n) => { await page.tap('#oc-rest'); await page.tap('#rl-' + n); await expect(page.locator('#rl-' + n)).toHaveCount(0); };

test('the rest counts down, can be changed or skipped, and turns orange when it is over', async ({ page }) => {
  await seed(page); await rest(page, 60); await toPlace(page, 'g'); await tap(page, '#go-g'); await expect(bar(page)).toBeHidden(); await log(page);
  await expect(left(page)).toHaveText(/^(1:00|0:5\d)$/); await expect(bar(page)).toContainText('rest left'); await page.tap('#restmore'); await expect(left(page)).toHaveText(/^1:1\d$/); await page.tap('#restless'); await page.tap('#restless'); await expect(left(page)).toHaveText(/^0:[34]\d$/);
  await page.reload(); await expect(left(page)).toHaveText(/^0:[34]\d$/); // the change is kept too
  await page.clock.runFor(60000); await expect(bar(page)).toHaveClass(/over/); await expect(bar(page)).toContainText('over. Time for your next set'); await expect(page.locator('#restmore')).toBeHidden();
  await page.tap('#restskip'); await expect(bar(page)).toBeHidden(); await page.reload(); await expect(page.locator('#finish')).toBeVisible(); await expect(bar(page)).toBeHidden();
  await log(page); await expect(bar(page)).toBeVisible(); await expect(bar(page)).not.toHaveClass(/over/); await expect(left(page)).toHaveText(/^(1:00|0:5\d)$/); // the next set starts afresh
});

test('count up never turns orange, and the choice is remembered', async ({ page }) => {
  await seed(page); await expect(page.locator('#oc-rest')).toContainText('1½ min rest'); await rest(page, 0); await page.reload(); await expect(page.locator('#oc-rest')).toContainText('Rest counts up');
  await toPlace(page, 'g'); await tap(page, '#go-g'); await log(page); await expect(bar(page)).toContainText('resting'); const grey = await bar(page).evaluate(e => getComputedStyle(e).backgroundColor);
  for (const min of [2, 10, 30]) { await page.clock.runFor(min * 6e4); await expect(bar(page)).toBeVisible(); await expect(bar(page)).not.toHaveClass(/over/); expect(await bar(page).evaluate(e => getComputedStyle(e).backgroundColor)).toBe(grey); }
  await expect(left(page)).toHaveText(/^42:/); await expect(page.locator('#restline')).toBeHidden(); await page.reload(); await expect(left(page)).toHaveText(/^42:/);
});

test('plan times use the rest that was picked', async ({ page }) => {
  await seed(page); const mins = async n => { await page.tap('#rl-' + n); return Number((await page.textContent('#plansum')).match(/About (\d+) min/)[1]); };
  await toPlace(page, 'g'); await tap(page, '#pl-g'); await page.tap('#ar-Chest'); await page.tap('#ar-Legs'); await tap(page, '#makeplan'); const [a, b, c, up] = [await mins(60), await mins(90), await mins(120), await mins(0)];
  expect(a).toBeLessThan(b); expect(b).toBeLessThan(c); expect(up).toBe(c); // all of these are big moves, 2 minutes by the app's own rule
});

/* ---------- the week ---------- */
test('the week shows the days trained and what they worked', async ({ page }) => {
  await seed(page, [[0, C, 40, 10], [0, C, 40, 10], [2, L, 50, 10], [9, H, 80, 10]]); await page.tap('#t-history');
  await expect(page.locator('.wh h2')).toHaveText('This week'); await expect(page.locator('.wt')).toHaveText('2 days trained, 3 sets'); await expect(page.locator('.wd .yes')).toHaveCount(2); await expect(page.locator('#wk-on')).toBeDisabled();
  await expect(page.locator('.wday')).toContainText('TodayChest'); await expect(page.locator('.wday')).toContainText('Also helped:'); await page.tap('#wd-2026-06-03'); await expect(page.locator('.wday')).toContainText('WednesdayBack');
  await page.tap('.wday .fill'); await expect(page.locator('main')).toContainText('Lat pulldown'); await page.tap('#back');
  await page.tap('#wk-back'); await expect(page.locator('.wh h2')).toHaveText('Last week'); await expect(page.locator('.wt')).toHaveText('1 day trained, 1 set'); await expect(page.locator('#wk-back')).toBeDisabled(); await page.tap('#wk-on'); await expect(page.locator('.wh h2')).toHaveText('This week');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
});

/* ---------- body weight ---------- */
const me = { main: { h: 170, w: 70, u: 'kg', y: 1990, sex: 'f' } }, weights = { '2026-05-01': { w: 72, u: 'kg' }, '2026-06-01': { w: 71, u: 'kg' } };
const weigh = async (page, v) => { await page.tap('#addw'); await page.fill('#bwin', v); await page.tap('#savew'); };

test('a weight is saved once a day, checked, and goes to Your details too', async ({ page }) => {
  await seed(page, [[1, C, 40, 10]], { me }); await page.tap('#t-progress'); await weigh(page, '7'); await expect(page.locator('#bw .err')).toHaveText('Enter a weight between 20 and 400');
  await page.locator('#bwin').pressSequentially('1'); await expect(page.locator('#bw .err')).toHaveCount(0); await page.fill('#bwin', '71,4'); await page.press('#bwin', 'Enter');
  expect(await get(page, 'weights')).toEqual({ '2026-06-05': { w: 71.4, u: 'kg' } }); expect((await get(page, 'me')).main).toEqual({ ...me.main, w: 71.4 });
  await weigh(page, '71'); expect(Object.keys(await get(page, 'weights'))).toHaveLength(1); await expect(page.locator('.bwn')).toHaveText('71 kg today');
});

test('the charts, the list and deleting an entry', async ({ page }) => {
  await seed(page, [[1, D, 10, 10]], { me: { main: { ...me.main, w: 71 } }, weights }); await page.tap('#t-progress'); await expect(page.locator('#bw')).toContainText('Down 1 kg since'); await expect(page.locator('#bw .chart')).toHaveCount(2);
  await expect(page.locator('#bw .chart').last()).toHaveAttribute('aria-label', 'Weight lifted each week, most 200 kg'); // both dumbbells, as in Total lifted
  await page.tap('#wlist'); await page.tap('#dw-2026-06-01'); expect((await get(page, 'me')).main.w).toBe(72); await page.tap('#toast button'); expect((await get(page, 'me')).main.w).toBe(71); expect(await get(page, 'weights')).toEqual(weights);
  await page.tap('#ws-52'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
});

test('body weights are in the backup, come back after a factory reset, and bad ones are dropped', async ({ page }) => {
  await seed(page, [[1, C, 40, 10]], { me, weights }); await rest(page, 120); await page.tap('#t-settings'); await page.tap('#reset'); await expect(page.locator('.wipe')).toContainText('2 body weights you saved');
  const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#keepcopy')]), text = fs.readFileSync(await d.path(), 'utf8'); await calm(page); await page.tap('#erase'); await expect(page.locator('#erased')).toBeVisible(); expect(await get(page, 'weights')).toEqual({});
  const o = JSON.parse(text); Object.assign(o.weights, { '2026-13-40': { w: 70, u: 'kg' }, '2026-06-02': { w: 5, u: 'kg' }, x: { w: 70 } });
  await page.locator('input[type=file]').first().setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) }); await expect(page.locator('dialog')).toContainText('2 body weights'); await page.tap('#restore');
  expect(await get(page, 'weights')).toEqual(weights); await page.tap('#t-home'); await expect(page.locator('#oc-rest')).toContainText('2 min rest');
});

test('restoring an older backup keeps the weight from a later weigh-in', async ({ page }) => {
  await seed(page, [[1, C, 40, 10]], { me, weights }); const old = await page.evaluate(() => backupText()); await page.tap('#t-progress'); await weigh(page, '69'); await page.evaluate(t => restore(readBackup(t)), old);
  expect((await get(page, 'me')).main.w).toBe(69); expect(Object.keys(await get(page, 'weights'))).toHaveLength(3);
  const older = JSON.parse(old); delete older.weights; await page.evaluate(t => restore(readBackup(t)), JSON.stringify(older)); expect(Object.keys(await get(page, 'weights'))).toHaveLength(3); // a backup from before weights existed
});
