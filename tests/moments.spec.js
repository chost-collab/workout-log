// New personal bests as they are logged. Badges are in awards.spec.js.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
// n workouts, one every other day up to two days ago, each with one set of 100 kg x 10.
const seed = async (page, n, items = ['bench-press', 'goblet-squat']) => {
  await page.evaluate(([n, items]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, p2 = n => String(n).padStart(2, '0');
    s('collections', { g: { name: 'Gym', items: items.map(i => 'x-' + i), at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g' } });
    for (let i = n; i > 0; i--) { const d = new Date(2026, 5, 5 - 2 * i, 17), t = +d; W['w' + i] = { p: 'g', n: 'Gym', at: t, end: t + 18e5 }; s(`day.${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, { ['s' + i]: { p: 'g', s: 'w' + i, ex: 'x-bench-press', n: 'Bench press', w: 100, r: 10, u: 'kg', t: t + 6e4 } }); }
    s('workouts', W);
  }, [n, items]);
  await page.reload(); await toPlace(page, 'g'); await tap(page, '#go-g'); await tap(page, '#pt-all');
};
const log = async (page, id, r, w) => { await tap(page, '#b-x-' + id); await page.tap('#setgo'); await tap(page, '#op' + r); await tap(page, '#op' + w); };

test('a new best says so as it is logged, goes by itself, and undo takes it back', async ({ page }) => {
  await seed(page, 2); const m = page.locator('#moment');
  await log(page, 'bench-press', 1, 1); await expect(m).toBeHidden();
  await log(page, 'bench-press', 1, 2); await expect(m).toContainText('Bench press, 102.5 kg × 10'); await expect(m).toContainText('Before: 100 kg × 10, Jun 1');
  await page.clock.runFor(6000); await expect(m).toBeHidden();
  await log(page, 'bench-press', 2, 1); await expect(m).toContainText('earlier today'); await page.tap('#toast button'); await expect(m).toBeHidden();
});

test('a first go at an exercise and a warm-up are not bests', async ({ page }) => {
  await seed(page, 2); await log(page, 'goblet-squat', 1, 1); await expect(page.locator('#moment')).toBeHidden();
  await tap(page, '#b-x-bench-press'); await page.tap('#setgo'); await tap(page, '#ot'); await tap(page, '#pw'); await tap(page, '#setwu'); await tap(page, '#logother'); await expect(page.locator('#moment')).toBeHidden();
});

test('a hold says so once its screen closes, extra time counts, and a small card never hides Finish', async ({ page }) => {
  await seed(page, 2, ['bench-press', 'plank']); await page.evaluate(() => { const d = '2026-06-03', w = Object.keys(all('workouts')).find(k => group(k)?.d === d); putSet(d, 'pl', { p: 'g', s: w, ex: 'x-plank', n: 'Plank', w: 0, r: 30, u: 'kg', t: Date.now() - 1728e5 }); render(); });
  const m = page.locator('#moment'); await tap(page, '#b-x-plank'); await tap(page, '#op1'); await page.clock.runFor(36000); await expect(m).toBeHidden(); await page.clock.runFor(8000); await tap(page, '#holdmore'); await expect(m).toContainText('Before: 30 sec');
  await page.locator('#momentok').evaluate(e => Promise.all(e.getAnimations().map(a => a.finished))); // it drops in from above
  const a = await page.locator('#momentok').boundingBox(), b = await page.locator('#finish').boundingBox(); expect(b.y + b.height).toBeLessThanOrEqual(a.y + 1);
});

