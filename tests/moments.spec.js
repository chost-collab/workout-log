// New personal bests as they are logged, and milestones.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(700); };
// n workouts, one every other day up to two days ago, each with one set of 100 kg x 10.
const seed = async (page, n, items = ['bench-press', 'goblet-squat']) => {
  await page.evaluate(([n, items]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, p2 = n => String(n).padStart(2, '0');
    s('collections', { g: { name: 'Gym', items: items.map(i => 'x-' + i), at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g' } });
    for (let i = n; i > 0; i--) { const d = new Date(2026, 5, 5 - 2 * i, 17), t = +d; W['w' + i] = { p: 'g', n: 'Gym', at: t, end: t + 18e5 }; s(`day.${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, { ['s' + i]: { p: 'g', s: 'w' + i, ex: 'x-bench-press', n: 'Bench press', w: 100, r: 10, u: 'kg', t: t + 6e4 } }); }
    s('workouts', W);
  }, [n, items]);
  await page.reload(); await tap(page, '#go-g'); await tap(page, '#pt-all');
};
const log = async (page, id, r, w) => { await tap(page, '#b-x-' + id); await tap(page, '#op' + r); await tap(page, '#op' + w); };

test('a new best says so as it is logged, goes by itself, and undo takes it back', async ({ page }) => {
  await seed(page, 2); const m = page.locator('#moment');
  await log(page, 'bench-press', 1, 1); await expect(m).toBeHidden();
  await log(page, 'bench-press', 1, 2); await expect(m).toContainText('Bench press, 102.5 kg × 10'); await expect(m).toContainText('Before: 100 kg × 10, Jun 1');
  await page.clock.runFor(6000); await expect(m).toBeHidden();
  await log(page, 'bench-press', 2, 1); await expect(m).toContainText('earlier today'); await page.tap('#toast button'); await expect(m).toBeHidden();
});

test('a first go at an exercise and a warm-up are not bests', async ({ page }) => {
  await seed(page, 2); await log(page, 'goblet-squat', 1, 1); await expect(page.locator('#moment')).toBeHidden();
  await tap(page, '#b-x-bench-press'); await tap(page, '#ot'); await tap(page, '#pw'); await tap(page, '#setwu'); await tap(page, '#logother'); await expect(page.locator('#moment')).toBeHidden();
});

test('the tenth workout is a milestone on the finish page, after it, and on Progress', async ({ page }) => {
  await seed(page, 9); await log(page, 'bench-press', 1, 1); await tap(page, '#finish'); await expect(page.locator('.mile')).toContainText(['10 workouts', '10,000 kg lifted']);
  await tap(page, '#done'); await expect(page.locator('#moment')).toContainText('10 workouts and 10,000 kg lifted'); await tap(page, '#momentok'); await expect(page.locator('#moment')).toBeHidden();
  await tap(page, '#t-progress'); await expect(page.locator('#miles .got figure')).toHaveCount(3); await tap(page, '#allmiles'); await expect(page.locator('#miles .got figure')).toHaveCount(4); await expect(page.locator('#miles .nextup').first()).toContainText('15 more to go');
});

test('weeks in a row stop at a missed week, and holds add no weight', async ({ page }) => {
  const at = (...l) => page.evaluate(l => { const m = milestones(l.map(([m, d]) => ({ t: +new Date(2026, m, d, 18), lifted: 0 })), +new Date(2026, 5, 5)); return [m.got.filter(g => g.kind === 'weeks').length, m.next.find(q => q.kind === 'weeks').at]; }, l);
  expect(await at([4, 14], [4, 21], [4, 28], [5, 4])).toEqual([1, 4]); expect(await at([4, 7], [4, 21], [4, 28], [5, 4])).toEqual([0, 3]); expect(await at([4, 7], [4, 14])).toEqual([0, 0]);
  // Across the clock change in March
  expect(await at([2, 18], [2, 25], [3, 1], [3, 8])).toEqual([1, 0]);
});

test('a hold says so once its screen closes, extra time counts, and a small card never hides Finish', async ({ page }) => {
  await seed(page, 2, ['bench-press', 'plank']); await page.evaluate(() => { const d = '2026-06-03', w = Object.keys(all('workouts')).find(k => group(k)?.d === d); putSet(d, 'pl', { p: 'g', s: w, ex: 'x-plank', n: 'Plank', w: 0, r: 30, u: 'kg', t: Date.now() - 1728e5 }); render(); });
  const m = page.locator('#moment'); await tap(page, '#b-x-plank'); await tap(page, '#op1'); await page.clock.runFor(36000); await expect(m).toBeHidden(); await page.clock.runFor(8000); await tap(page, '#holdmore'); await expect(m).toContainText('Before: 30 sec');
  await page.locator('#momentok').evaluate(e => Promise.all(e.getAnimations().map(a => a.finished))); // it drops in from above
  const a = await page.locator('#momentok').boundingBox(), b = await page.locator('#finish').boundingBox(); expect(b.y + b.height).toBeLessThanOrEqual(a.y + 1);
});

test('milestones follow what is there: deleting a workout takes one back, and an empty app has none', async ({ page }) => {
  await seed(page, 10); expect(await page.evaluate(() => miles().got.filter(m => m.kind === 'workouts').length)).toBe(1);
  await page.evaluate(() => { const g = groups().at(-1); for (const s of g.sets) putSet(s.d, s.id, null); }); expect(await page.evaluate(() => miles().got.filter(m => m.kind === 'workouts').length)).toBe(0);
  await tap(page, '#finish'); await page.evaluate(() => eraseAll()); await page.reload(); expect(await page.evaluate(() => miles().got)).toEqual([]);
});
