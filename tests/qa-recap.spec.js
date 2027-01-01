// QA checks of the monthly recap, in the corners recap.spec.js leaves out.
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

// Earlier workouts: sets is a list of days, each { ago, l: [[exercise, weight, reps]] }.
const past = (page, days, items, prefs = {}) => page.evaluate(([days, items, prefs]) => {
  const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, now = new Date();
  s('collections', { g: { name: 'Gym', items: items.map(i => 'x-' + i), at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g', ...prefs } });
  days.forEach(({ ago, l }, i) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 12), o = {}; l.forEach(([ex, w, r], j) => { o[`s${i}-${j}`] = { p: 'g', s: 'w' + i, ex: 'x-' + ex, n: ex, w, r, u: 'kg', t: +d + j * 1000 }; }); W['w' + i] = { p: 'g', n: 'Gym', at: +d - 1000, end: +d + 18e5 }; s('day.' + d.toLocaleDateString('sv'), o); });
  s('workouts', W);
}, [days, items, prefs]).then(() => page.reload());
const go = async page => { await toPlace(page, 'g'); await tap(page, '#go-g'); await tap(page, '#pt-all'); };
const at = async (page, y, m, d) => { await page.clock.setSystemTime(new Date(y, m, d, 18)); };
const open = async (page, m) => { await page.evaluate(m => go('month/' + m), m); await page.clock.runFor(900); };
const wide = page => page.evaluate(() => document.documentElement.scrollWidth - 412);

test('31 March is held against all of February, and the sums are right', async ({ page }) => {
  await at(page, 2026, 2, 31); await past(page, [{ ago: 60, l: [['bench-press', 40, 10]] }, { ago: 31, l: [['bench-press', 50, 10], ['push-up', 0, 12]] }, { ago: 10, l: [['bench-press', 60, 10], ['bench-press', 60, 8]] }, { ago: 0, l: [['push-up', 0, 15], ['goblet-squat', 20, 10]] }], ['bench-press', 'push-up', 'goblet-squat']);
  await open(page, '2026-03'); const t = page.locator('main'); await expect(page.locator('.mh')).toContainText('1 to'); await expect(page.locator('.mh')).toContainText('28'); await expect(page.locator('#mdays')).toHaveText('2 days trained'); await expect(t).toContainText('1 more than February');
  await expect(page.locator('#mlift')).toContainText('1,280 kg'); await expect(page.locator('#mbests')).toContainText('2 personal bests'); await expect(page.locator('#mb-x-push-up')).toContainText('12 reps before'); await expect(page.locator('#mb-x-bench-press')).toContainText('50 kg × 10 before'); await expect(page.locator('#mfresh')).toContainText('Goblet squat');
  await page.evaluate(() => { setPref({ unit: 'lb' }); render(); }); await expect(page.locator('#mlift')).toContainText('2,822 lb'); await expect(page.locator('#mb-x-bench-press')).toContainText('132.5 lb × 10'); expect(await wide(page)).toBeLessThanOrEqual(0);
  await tap(page, '#mo-back'); await expect(page.locator('h1')).toContainText('February'); await expect(page.locator('#mdays')).toHaveText('1 day trained'); await tap(page, '#mo-back'); await expect(page.locator('h1')).toContainText('January'); await expect(page.locator('#mo-back')).toBeDisabled();
});

test('a month of body weight moves and holds only, with a workout still going', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['push-up', 0, 12], ['plank', 0, 40]] }, { ago: 30, l: [['push-up', 10, 12], ['plank', 0, 30]] }], ['push-up', 'plank']); await go(page); await page.evaluate(() => addSet('x-push-up', 20, 0)); await open(page, '2026-06');
  await expect(page.locator('#mlift')).toHaveCount(0); await expect(page.locator('#mb-x-plank')).toContainText('30 sec before'); await expect(page.locator('#mb-x-push-up')).toHaveCount(0); await expect(page.locator('#mdays')).toHaveText('2 days trained'); expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('an exercise since deleted keeps its name, and markup in it stays text', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['bench-press', 50, 10]] }], ['bench-press']); await page.evaluate(() => { const d = days()[0], [id, s] = Object.entries(setsOf(d))[0]; putSet(d, id + 'z', { ...s, ex: 'u-gone', n: '<b>Old press' }); }); await open(page, '2026-06'); await expect(page.locator('#mbests')).toContainText('<b>Old press');
});

test('the card on the start page goes for good after Not now or a look, and comes back next month', async ({ page }) => {
  await past(page, [{ ago: 20, l: [['bench-press', 50, 10]] }], ['bench-press']); await expect(page.locator('#recapcard')).toContainText('1 workout to look back on'); const old = await page.evaluate(() => backupText()); await tap(page, '#norecap'); await expect(page.locator('#recapcard')).toHaveCount(0);
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(old) }); await tap(page, '#restore'); await page.goto('./'); await expect(page.locator('#go-g')).toBeVisible(); await expect(page.locator('#recapcard')).toHaveCount(0);
  await at(page, 2026, 5, 8); await page.reload(); await expect(page.locator('#recapcard')).toHaveCount(0); await at(page, 2026, 6, 2); await page.reload(); await expect(page.locator('#go-g')).toBeVisible(); await expect(page.locator('#recapcard')).toHaveCount(0); // nothing done in June
});

test('medals sit in the month they were reached', async ({ page }) => {
  await past(page, Array.from({ length: 10 }, (_, i) => ({ ago: 6 + i, l: [['push-up', 0, 10]] })), ['push-up']); await open(page, '2026-05'); await expect(page.locator('#mgot')).toContainText('10 workouts'); expect(await page.evaluate(() => inMonth('2026-06').length)).toBe(0); await open(page, '2026-06'); await expect(page.locator('#nomonth')).toHaveText('No workouts this month yet.');
});

test('the recap opens quickly with 400 workouts', async ({ page }) => {
  const l = ['bench-press', 'push-up', 'biceps-curl', 'leg-press', 'lat-pulldown'].flatMap(e => [0, 1, 2].map(i => [e, 40, 8 + i])); await past(page, Array.from({ length: 400 }, (_, i) => ({ ago: 1 + i, l })), ['bench-press']); const t = Date.now(); await page.evaluate(() => go('month/2026-05')); const ms = Date.now() - t; expect(ms).toBeLessThan(1500); await expect(page.locator('#mdays')).toHaveText('31 days trained');
});
