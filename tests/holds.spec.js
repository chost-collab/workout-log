// Timed holds: sets that keep seconds, and the screen that counts them down.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(700); };
const seed = async (page, items, sets = {}) => {
  await page.evaluate(([items, sets]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), at = +new Date(2026, 5, 3, 17);
    s('collections', { h: { name: 'Home', items: items.map(i => 'x-' + i), kit: { u: 'kg', w: { dumbbell: [5, 10, 15] }, has: [], mid: 1 }, at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'h' } });
    const day = {}; for (const ex in sets) sets[ex].forEach(([w, r], i) => { day[ex + i] = { p: 'h', s: 'w', ex: 'x-' + ex, n: ex, w, r, u: 'kg', t: at + i * 6e4 }; });
    if (Object.keys(day).length) { s('day.2026-06-03', day); s('workouts', { w: { p: 'h', n: 'Home', at, end: at + 18e5 } }); }
  }, [items, sets]);
  await page.reload();
};
const today = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('workoutlog.day.2026-06-05') || '{}')).sort((a, b) => a.t - b.t).map(s => [s.ex, s.w, s.r]));

test('a hold counts down and logs itself, and extra time can be added', async ({ page }) => {
  await seed(page, ['plank'], { plank: [[0, 40], [0, 40]] }); await tap(page, '#go-h'); await tap(page, '#pt-all'); await tap(page, '#b-x-plank');
  await expect(page.locator('.box .o')).toHaveText(['35 sec', '40 sec', '45 sec']); await tap(page, '#op1');
  await expect(page.locator('#hsay')).toHaveText('Get into position'); await page.clock.runFor(5000); await expect(page.locator('#hsay')).toHaveText('Hold'); expect(await today(page)).toEqual([]);
  await page.clock.runFor(41000); await expect(page.locator('#hsay')).toHaveText('40 sec logged'); expect(await today(page)).toEqual([['x-plank', 0, 40]]);
  await page.clock.runFor(10000); await tap(page, '#holdmore'); const [[, , r]] = await today(page); expect(r).toBeGreaterThan(48); expect(r).toBeLessThan(54); await expect(page.locator('#hold')).toHaveCount(0);
});

test('stopping early logs the time held, and a slip or cancel logs nothing', async ({ page }) => {
  await seed(page, ['plank']); await tap(page, '#go-h'); await tap(page, '#pt-all');
  await tap(page, '#b-x-plank'); await tap(page, '#op1'); await tap(page, '#holdgo'); await tap(page, '#holdstop'); expect(await today(page)).toEqual([]);
  await tap(page, '#b-x-plank'); await tap(page, '#op1'); await page.keyboard.press('Escape'); await expect(page.locator('#hold')).toHaveCount(0); expect(await today(page)).toEqual([]);
  await tap(page, '#b-x-plank'); await tap(page, '#op1'); await tap(page, '#holdgo'); await page.clock.runFor(11400); await tap(page, '#holdstop'); expect(await today(page)).toEqual([['x-plank', 0, 12]]);
});

test('a side plank does both sides and keeps the shorter time', async ({ page }) => {
  await seed(page, ['side-plank']); await tap(page, '#go-h'); await tap(page, '#pt-all'); await tap(page, '#b-x-side-plank'); await tap(page, '#op1');
  await page.clock.runFor(26000); await expect(page.locator('#hsay')).toHaveText('Swap sides'); expect(await today(page)).toEqual([]);
  await tap(page, '#holdgo'); await page.clock.runFor(9400); await tap(page, '#holdstop'); expect(await today(page)).toEqual([['x-side-plank', 0, 10]]);
});

test('a hold with a dumbbell asks for its weight and stays out of the total lifted', async ({ page }) => {
  await seed(page, ['dumbbell-hold'], { 'dumbbell-hold': [[10, 30]] }); await tap(page, '#go-h'); await tap(page, '#pt-all'); await tap(page, '#b-x-dumbbell-hold'); await tap(page, '#op1'); await tap(page, '#op2'); await tap(page, '#holdlog');
  expect(await today(page)).toEqual([['x-dumbbell-hold', 15, 30]]); await tap(page, '#finish'); await expect(page.locator('#newbest')).toContainText('15 kg × 30 sec'); await tap(page, '#done');
  expect(await page.evaluate(() => liftedIn(liftLog(), 'all', Date.now()))).toEqual({ kg: 0, noWeight: 0 });
});

test('plans ask for 5 seconds more, and the chart is in seconds', async ({ page }) => {
  await seed(page, ['plank'], { plank: [[0, 40], [0, 35]] }); await tap(page, '#pl-h'); await tap(page, '#ar-Core'); await tap(page, '#makeplan');
  await expect(page.locator('.prow')).toContainText('sets of 20 to 60 sec'); await expect(page.locator('.prow')).toContainText('Aim for 40 sec');
  await page.evaluate(() => go('lift/x-plank')); await expect(page.locator('#lv')).toContainText('40 sec'); await expect(page.locator('.wk')).toContainText('40 sec, 35 sec');
});
