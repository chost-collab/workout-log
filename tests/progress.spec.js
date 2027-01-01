// Progress: the muscle map, what changed, charts and personal bests.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 5, 30, 10).getTime(), DAY = 864e5;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const places = { g: { name: 'Gym', items: ['x-chest-press-machine', 'x-lat-pulldown', 'x-assisted-pull-up', 'x-push-up', 'u-rope'], kit: null, at: 1 }, h: { name: 'Home', items: ['x-push-up'], kit: null, at: 2 } };
// log: [[days ago, exercise, kg, reps...], ...]. Sets from before workouts existed have no workout id.
const seed = async (page, log, more = {}) => {
  const days = {}; log.forEach(([ago, ex, w, ...reps], i) => reps.forEach((r, j) => { const t = NOW - ago * DAY + i * 1e4 + j * 1e3, d = new Date(t), k = 'day.' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, 0) + '-' + String(d.getDate()).padStart(2, 0); (days[k] ??= {})['s' + i + '_' + j] = { p: 'g', ex, n: ex, w, r, u: 'kg', t, ...(more.workouts?.['w' + ago] ? { s: 'w' + ago } : {}) }; }));
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, exercises: { 'u-rope': { name: 'Rope thing', body: 0, kit: '', inc: 2.5, part: 'Back' } }, prefs: { main: { unit: 'kg', place: 'g' } }, ...days, ...more }); await page.reload();
};
const C = 'x-chest-press-machine', L = 'x-lat-pulldown', A = 'x-assisted-pull-up';

test('the muscle map counts sets by muscle, and leads to a plan', async ({ page }) => {
  await seed(page, []); await page.tap('#t-progress'); await expect(page.locator('#noprog')).toBeVisible();
  await seed(page, [[1, C, 40, 10, 10, 10], [1, 'u-rope', 10, 10], [8, C, 40, 10, 10, 10]]); await expect(page.locator('#t-progress')).toHaveAttribute('aria-current', '');
  await expect(page.locator('#mushint')).toContainText('Not trained: back, lower back, biceps'); await expect(page.locator('#offmap')).toContainText('Not on the map: Rope thing');
  await page.tap('#aslist'); await expect(page.locator('#mr-chest')).toContainText('3 sets'); await expect(page.locator('#mr-triceps')).toContainText('1.5 sets');
  await page.tap('#sp-28'); await expect(page.locator('#mr-chest')).toContainText('1.5 sets');
  await page.tap('.man >> nth=0 >> [data-k=chest]'); await expect(page.locator('#mpart')).toContainText('1.5 sets a week on average'); await expect(page.locator('#mpart')).toContainText('6 sets in 4 weeks');
  await expect(page.locator('.mplans button')).toHaveText(['Plan chest at Gym', 'Plan chest at Home']); await page.tap('#mp-g');
  await expect(page.locator('#ar-Chest')).toHaveAttribute('aria-pressed', 'true'); await page.waitForTimeout(900); await page.tap('#makeplan'); await expect(page.locator('h1')).toHaveText('Chest');
  await page.tap('#back'); await page.tap('#back'); await expect(page.locator('h1')).toHaveText('Progress');
});

test('changes say why, using the plan’s own reason when there is one', async ({ page }) => {
  const at = ago => NOW - ago * DAY, item = { ex: C, sets: 3, first: 3, w: 42.5, u: 'kg', aim: 8, why: 'up', was: 40 };
  await seed(page, [[9, C, 40, 12, 12, 11], [9, L, 50, 7, 7, 6], [9, A, 30, 12, 12, 12], [2, C, 42.5, 9, 8], [2, L, 47.5, 10, 10], [2, A, 27.5, 8, 8]], { workouts: { w2: { p: 'g', n: 'Gym', at: at(2), end: at(2) + 3e6, plan: { areas: ['Chest'], limit: 0, list: [item], start: [item], swaps: [], log: [] } } } });
  await page.tap('#t-progress'); const rows = page.locator('[id^=ch-]'); await expect(rows).toHaveCount(3);
  await expect(rows.filter({ hasText: 'Chest press' })).toContainText('40 to 42.5 kg, Jun 28You hit every rep, so it went up'); // guessing would say it was just picked
  await expect(rows.filter({ hasText: 'Lat pulldown' })).toContainText('It was heavy, so it came down');
  await expect(rows.filter({ hasText: 'Assisted' })).toContainText('You hit every rep, so the help went down'); await expect(rows.filter({ hasText: 'Assisted' }).locator('.arr')).toHaveAttribute('aria-label', 'Harder');
});

test('an exercise shows its chart, bests and workouts, and when it is stuck', async ({ page }) => {
  await seed(page, [[36, L, 50, 12, 12], [29, L, 50, 10], [22, L, 50, 10], [15, L, 50, 10], [8, L, 50, 10, 9], [30, A, 40, 8], [3, A, 30, 9], [2, 'u-rope', 10, 10]]);
  await page.tap('#t-progress'); await expect(page.locator('#st-' + L)).toContainText('Lat pulldown is stuckNo new best in 5 weeks'); await page.tap('#l-' + L);
  await expect(page.locator('#stuck')).toContainText('over 4 workouts'); await expect(page.locator('#lv')).toContainText('66.5 kg'); await expect(page.locator('.wk tbody tr')).toHaveCount(5); await expect(page.locator('.wk tbody tr').first()).toContainText('50 kg × 10, 50 kg × 9');
  await expect(page.locator('.tiles')).toContainText('Heaviest50 kg12 reps'); await page.locator('#chart rect').first().tap(); await expect(page.locator('#lv')).toContainText('70 kg');
  await page.tap('#howto'); await page.tap('#back'); await page.tap('#back'); await page.tap('#l-' + A);
  await expect(page.locator('.panel')).toContainText('Least help used30 kg'); await expect(page.locator('.tiles')).toContainText('Least help30 kg9 reps'); await expect(page.locator('main')).not.toContainText(/[-−]\d/); // never a minus weight
  await page.tap('#back'); await page.tap('#l-u-rope'); await expect(page.locator('main')).toContainText('One workout so far');
  await page.tap('#back'); await page.tap('#t-settings'); await page.tap('[data-u=lb]'); await page.tap('#t-progress'); await page.tap('#l-' + L); await expect(page.locator('.tiles')).toContainText('Heaviest110 lb');
});

test('a new best shows before finishing, but not for a first go or an equal set', async ({ page }) => {
  await seed(page, [[5, C, 40, 10], [5, A, 30, 8]]); await toPlace(page, 'g'); await page.tap('#go-g');
  const log = async (id, w) => { await page.tap('#b-' + id); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op' + w); };
  await log(C, 1); await log(L, 1); await page.tap('#finish'); await expect(page.locator('#newbest')).toHaveCount(0); await page.tap('#keep');
  await log(C, 2); await log(A, 0); await page.tap('#finish'); await expect(page.locator('#newbest')).toHaveText('New personal bestsChest press machine, 42.5 kg × 10Assisted pull-up, 27.5 kg × 8');
});

test('the sums come out right', async ({ page }) => {
  expect(await page.evaluate(() => {
    const N = 1000 * DAY, c = 'x-chest-press-machine', W = (ago, id, w, ...r) => ({ t: N - ago * DAY, sets: r.map(r => ({ id, w, r })) });
    return [LIB.filter(x => !Object.keys(trainsOf(x.id)).length).map(x => x.id), strength({ id: c, w: 60, r: 10 }), strength({ id: c, w: 60, r: 1 }), strength({ id: 'x-push-up', w: 0, r: 12 }), [0, 1.5, 4, 9.5, 10].map(levelOf),
      !!stuckSince(seriesOf(c, [30, 22, 15, 8, 1].map(a => W(a, c, 40, a === 30 ? 12 : 10))), N), stuckSince(seriesOf(c, [30, 22, 15, 8, 1].map((a, i) => W(a, c, 40, 8 + i))), N), stuckSince(seriesOf(c, [12, 9, 6, 3, 1].map(a => W(a, c, 40, 10))), N),
      changesOf(c, seriesOf(c, [W(9, c, 40, 12, 12), W(5, c, 42.5, 7, 7), W(1, c, 40, 9)])).map(q => [q.from, q.to, q.why]), bestsOf([]), changesOf(c, [])];
  })).toEqual([[], 80, 60, 12, [0, 1, 2, 2, 3], true, null, null, [[42.5, 40, 'heavy'], [40, 42.5, 'hit']], null, []]);
});
