// On the mat: workouts that need only a mat, Pilates, and stretching.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const X = ['push-up', 'biceps-curl', 'dumbbell-row', 'goblet-squat', 'plank', 'sit-up'].map(i => 'x-' + i);
const seed = async (page, more = {}, prefs = {}) => {
  const at = +new Date(2026, 5, 4, 18), day = {}; ['x-goblet-squat', 'x-goblet-squat', 'x-dumbbell-row'].forEach((ex, i) => { day['s' + i] = { p: 'h', s: 'w1', ex, n: ex, w: 10, r: 10, u: 'kg', t: at + i * 6e4 }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: X, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [], mid: 1 } }, g: { name: 'Gym', items: ['x-leg-press', 'x-lat-pulldown'], at: 1, seen: 99 } }, workouts: { w1: { p: 'h', n: 'Home', at, end: at + 18e5 } }, 'day.2026-06-04': day, prefs: { main: { unit: 'kg', place: 'h', rest: 90, ...prefs } }, ...more }); await page.reload();
};

test('stretches already done are saved if the app is reopened much later', async ({ page }) => {
  await seed(page); await page.evaluate(() => go('mat')); await tap(page, '#mt-st'); await tap(page, '#stmake'); await tap(page, '#stgo');
  const from = await page.evaluate(() => { G.did = [G.ids[0]]; G.t = 80; G.i = 1; A.stpause(); keepStretch(); return G.from; });
  await page.clock.fastForward(864e5); await page.reload(); await expect(page.locator('#hold')).toHaveCount(0);
  const saved = await page.evaluate(() => Object.values(all('stretches'))); expect(saved.length).toBe(1); expect(saved[0].list.length).toBe(1); expect(saved[0].at).toBe(from); expect(saved[0].end - from).toBeLessThan(60000);
  await page.reload(); expect(await page.evaluate(() => Object.keys(all('stretches')).length)).toBe(1);
});

test('nothing is saved much later when no stretch was finished', async ({ page }) => {
  await seed(page); await page.evaluate(() => go('mat')); await tap(page, '#mt-st'); await tap(page, '#stmake'); await tap(page, '#stgo');
  await page.clock.fastForward(1000); await page.evaluate(() => { A.stpause(); }); await page.clock.fastForward(864e5); await page.reload();
  await expect(page.locator('#hold')).toHaveCount(0); expect(await page.evaluate(() => Object.keys(all('stretches')).length)).toBe(0);
});
