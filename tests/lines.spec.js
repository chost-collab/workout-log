// The small lines that change with what the person owns, picks and has trained.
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

test('the set-up line names the first thing on the shopping page, only where equipment is listed', async ({ page }) => {
  await seed(page); const best = await page.evaluate(() => shopLine(here()).replace('First pick: ', '')); await expect(page.locator('.setup small')).toHaveText('5 exercises and your equipment. Best buy: ' + best);
  await page.locator('#at-g').tap(); await expect(page.locator('.setup small')).toHaveText('1 exercise and equipment');
  await page.evaluate(() => { shopFor = () => []; setPref({ place: 'h' }); render(); }); await expect(page.locator('.setup small')).toHaveText('5 exercises and your equipment');
});

test('the stretches line matches what turning it on gives, for every choice', async ({ page }) => {
  await seed(page);
  const bad = await page.evaluate(() => { const bad = []; for (const kind of Object.keys(KINDS)) for (const area of matAreas({ kind })) for (const mins of MATMINS) { S.mat = { ...matOf(), kind, area, mins, end: 0 }; const said = matPage().match(/(\d+) stretch(?:es)?, taking (\d+) of your (\d+) min/); S.mat.end = 1; const p = matPlan(S.mat); if (!said || +said[1] !== p.ends.length || +said[2] !== stMins(p.ends) || +said[3] !== mins || matPage().includes('taking')) bad.push([kind, area, mins, said?.[0]]); } return bad; });
  expect(bad).toEqual([]);
  await page.evaluate(() => { S.mat = null; go('mat'); }); await expect(page.locator('#matend small')).toHaveText('4 stretches, taking 4 of your 20 min'); await page.locator('#matend').tap(); await expect(page.locator('#matend small')).toHaveText('For the muscles you work, inside the time you picked');
});

test('adding an exercise says which areas had the fewest sets in the last 7 days', async ({ page }) => {
  await seed(page); expect(await least(page)).toBe('Not trained in the last 7 days: legs, chest, back, arms and core.');
  await seed(page, [['push-up', 1, 3], ['dumbbell-row', 2, 3], ['biceps-curl', 3, 2], ['goblet-squat', 8, 3]]); expect(await least(page)).toBe('Not trained in the last 7 days: legs and core.');
  await seed(page, [['push-up', 1, 3], ['dumbbell-row', 2, 3], ['biceps-curl', 3, 1], ['goblet-squat', 4, 3], ['sit-up', 1, 3]]); expect(await least(page)).toBe('Least trained in the last 7 days: arms, 1 set.');
  expect(await page.evaluate(() => leastTrained({ rec: [], same: [], other: [], move: [] }))).toBe('');
});
