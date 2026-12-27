// QA: the small lines stay true after swaps, near the 7 day edge, and with exercises still to do.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const X = ['push-up', 'biceps-curl', 'dumbbell-row', 'goblet-squat', 'sit-up'].map(i => 'x-' + i);
// trained: [exercise, days ago, sets]
const seed = async (page, trained = []) => {
  const days = {}, workouts = {};
  trained.forEach(([ex, ago, n], i) => { const at = +new Date(2026, 5, 5 - ago, 9), d = new Date(at), k = 'day.' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); workouts['w' + i] = { p: 'h', n: 'Home', at, end: at + 18e5 }; days[k] ||= {}; for (let j = 0; j < n; j++) days[k]['s' + i + j] = { p: 'h', s: 'w' + i, ex: 'x-' + ex, n: ex, w: 10, r: 10, u: 'kg', t: at + j * 6e4 }; });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: X, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [], mid: 1 } }, g: { name: 'Gym', items: ['x-leg-press'], at: 1, seen: 99 } }, workouts, prefs: { main: { unit: 'kg', place: 'h', rest: 90 } }, ...days }); await page.reload();
};
const least = page => page.evaluate(() => { const l = here().items.map(ex).filter(Boolean); return leastTrained({ rec: l, same: [], other: [], move: [] }); });

test('after a swap the stretches go on top of the time, and the line does not say otherwise', async ({ page }) => {
  await seed(page); await page.evaluate(() => { S.mat = { ...matOf(), kind: 'Mix', area: 'Whole body', mins: 20, end: 0 }; S.plan = { ...matPlan(S.mat) }; });
  const line = () => page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = planEnds(S.plan); return d.querySelector('#planends small').textContent; });
  expect(await line()).toMatch(/^\d+ stretches, taking \d+ of your 20 min$/);
  await page.evaluate(() => { const l = [...S.plan.list], was = l.at(-1).ex, to = MATLIB.find(x => !l.some(q => q.ex === x.id)).id; l[l.length - 1] = { ...l.at(-1), ex: to }; S.plan = { ...S.plan, list: l, swaps: [[was, to]] }; });
  const said = await line(); expect(said).toMatch(/^\d+ stretches, taking \d+ min$/); await page.evaluate(() => A.planends()); expect(await page.evaluate(() => S.plan.ends.length)).toBe(parseInt(said));
});

test('an area still to do in this workout is not called untrained', async ({ page }) => {
  await seed(page); const plan = { areas: ['Legs', 'Core'], limit: 20, list: ['x-goblet-squat', 'x-sit-up'].map(ex => ({ ex, sets: 1, reps: [8, 12] })), start: [], swaps: [], log: [], missed: [], none: [], pairs: [] };
  await page.evaluate(() => { const { id, ...c } = here(); put('collections', id, { ...c, items: [...c.items, 'x-plank'] }); });
  await page.evaluate(p => put('workouts', 'z', { p: 'h', n: 'Home', at: Date.now(), plan: p }), plan); await page.reload();
  await page.evaluate(() => { addSet('x-goblet-squat', 10, 10); go('add'); }); await expect(page.locator('main .soft').first()).toHaveText('Not trained in the last 7 days: chest, back and arms.');
});

test('seven days are counted to the minute, without warm-ups, with own exercises and Pilates', async ({ page }) => {
  const at = (ago, more) => page.evaluate(([ago, more]) => { const t = Date.now() - 7 * 864e5 + ago, d = dayId(new Date(t)); localStorage.setItem('workoutlog.exercises', JSON.stringify({ 'u-mine': { name: 'My press', part: 'Chest' } })); localStorage.setItem('workoutlog.day.' + d, JSON.stringify({ a: { p: 'h', ex: 'u-mine', n: 'My press', w: 5, r: 10, u: 'kg', t, ...more }, b: { p: 'h', ex: 'x-pi-teaser', n: 'Teaser', w: 0, r: 5, u: 'kg', t, ...more } })); }, [ago, more]);
  await seed(page); await at(6e5, {}); await page.reload(); expect(await least(page)).toBe('Not trained in the last 7 days: legs, back and arms.');
  await at(-6e5, {}); await page.reload(); expect(await least(page)).toBe('Not trained in the last 7 days: legs, chest, back, arms and core.');
  await at(6e5, { wu: 1 }); await page.reload(); expect(await least(page)).toBe('Not trained in the last 7 days: legs, chest, back, arms and core.');
});
