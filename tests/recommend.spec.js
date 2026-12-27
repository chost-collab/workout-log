// The workout picked for each place on the start screen.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 26, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const DO = { Chest: ['bench-press', 'incline-dumbbell-press', 'pec-fly-machine'], Back: ['lat-pulldown', 'seated-cable-row', 'back-extension'], Legs: ['leg-press', 'romanian-deadlift', 'leg-curl', 'calf-raise'], Arms: ['biceps-curl', 'triceps-extension'], Core: ['sit-up', 'russian-twist'], Shoulders: ['shoulder-press-machine', 'lateral-raise'] };
// past: [days ago, ...areas], three sets of each exercise in an area.
const seed = async (page, past, prefs = {}) => {
  await page.evaluate(([past, DO, prefs]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, days = {}, p2 = n => String(n).padStart(2, '0'), kit = { u: 'kg', w: { dumbbell: [5, 10, 15] }, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 };
    s('collections', { g: { name: 'Gym', items: Object.values(DO).flat().map(i => 'x-' + i), at: 1, seen: 99 }, h: { name: 'Home', items: LIB.filter(x => canDo(x, kit)).map(x => x.id), kit, at: 2, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g', rest: 90, ...prefs } });
    past.forEach(([ago, ...areas], n) => { const d = new Date(2026, 5, 26 - ago, 17), o = days[`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`] ??= {}; areas.flatMap(a => DO[a]).forEach((e, j) => { for (let q = 0; q < 3; q++) o[`s${n}-${j}${q}`] = { p: 'g', s: 'w' + n, ex: 'x-' + e, n: e, w: 20, r: 10, u: 'kg', t: +d + (j * 3 + q) * 6e4 }; }); W['w' + n] = { p: 'g', n: 'Gym', at: +d, end: +d + 27e5 }; });
    for (const d in days) s('day.' + d, days[d]); s('workouts', W);
  }, [past, DO, prefs]);
  await page.reload();
};
const mins = async page => Number((await page.textContent('#plansum')).match(/About (\d+)/)[1]);
const week = [[9, 'Legs', 'Core'], [8, 'Back'], [6, 'Chest', 'Arms'], [4, 'Back'], [1, 'Chest', 'Shoulders']];

test('picks what has waited longest, rests what worked yesterday, and says why', async ({ page }) => {
  await seed(page, week, { goal: 3 });
  for (const k of ['g', 'h']) { await toPlace(page, k); const r = page.locator('#rec-' + k); await expect(r).toContainText('Legs'); await expect(r).toContainText('Legs last trained 9 days ago. Chest, shoulders and arms are still resting.'); await expect(r.locator('h2')).not.toContainText('hest'); }
});

test('a new phone gets a full body workout, in the time picked, and the time is kept', async ({ page }) => {
  await seed(page, []); await toPlace(page, 'g'); await expect(page.locator('#rec-g')).toContainText('Full body'); await expect(page.locator('#rec-g')).toContainText('A bit of everything to start with');
  for (const m of [20, 30, 60]) { await toPlace(page, 'h'); await tap(page, '#oc-mins'); await tap(page, '#mi-' + m); await expect(page.locator('.optl')).toHaveCount(0); await tap(page, '#rv-h'); expect(await mins(page)).toBeLessThanOrEqual(m); expect(await mins(page)).toBeGreaterThan(m * .7); await tap(page, '#back'); }
  await page.reload(); await expect(page.locator('#oc-mins')).toContainText('60 min'); expect(await page.evaluate(() => readBackup(backupText()).prefs.main.mins)).toBe(60);
});

test('starts exactly what the card and the plan page show', async ({ page }) => {
  await seed(page, week, { goal: 3 }); await toPlace(page, 'h'); await tap(page, '#rv-h'); const want = await page.evaluate(() => S.plan.list.map(q => [q.ex, q.sets])); await tap(page, '#back'); await toPlace(page, 'h'); await tap(page, '#rs-h');
  expect(await page.evaluate(() => [cur().p, cur().plan.list.map(q => [q.ex, q.sets])])).toEqual(['h', want]);
});

test('try another never repeats one until they run out, and a new time works from the plan page', async ({ page }) => {
  await seed(page, week, { goal: 3 }); await toPlace(page, 'g'); await tap(page, '#rv-g'); const seen = [await page.textContent('h1')];
  for (let i = 0; i < 3; i++) { await tap(page, '#otherrec'); seen.push(await page.textContent('h1')); } expect(new Set(seen).size).toBe(4);
  await tap(page, '#mi-20'); expect(await mins(page)).toBeLessThanOrEqual(20); await tap(page, '#startplan'); expect(await page.evaluate(() => cur().plan.limit)).toBe(20);
});

test('supersets carry over, and working out the other place saves nothing', async ({ page }) => {
  await seed(page, week, { goal: 3 }); await toPlace(page, 'g'); await tap(page, '#rv-g'); await tap(page, '#supersets'); await tap(page, '#back'); await expect(page.locator('#rec-g')).toContainText('Supersets'); await page.evaluate(() => { pickFor(places().find(c => c.id === 'h')); setPref({}); });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('workoutlog.prefs')).main.place)).toBe('g'); await toPlace(page, 'h'); await expect(page.locator('#rec-h')).toContainText('Supersets');
});

test('a place with only home-made exercises has no recommendation', async ({ page }) => {
  await page.evaluate(() => { const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)); s('exercises', { 'u-a': { name: 'Rope climb', part: 'Arms' } }); s('collections', { a: { name: 'Park', items: ['u-a'], at: 1, seen: 99 } }); }); await page.reload();
  await expect(page.locator('.places [aria-pressed]')).toHaveCount(1); await expect(page.locator('#rec-a')).toHaveCount(0); await expect(page.locator('#oc-rest')).toBeVisible(); await toPlace(page, 'a'); await tap(page, '#go-a'); await expect(page.locator('.box')).toHaveCount(1);
});

test('stays quick with three years of workouts', async ({ page }) => {
  await seed(page, Array.from({ length: 450 }, (_, i) => [i * 2 + 1, ['Chest', 'Back', 'Legs'][i % 3]]));
  expect(await page.evaluate(() => { render(); const t = performance.now(); render(); return performance.now() - t; })).toBeLessThan(400);
});

test('adding exercises, saving and a backup all work from a recommended plan', async ({ page }) => {
  await seed(page, week, { goal: 3 }); await toPlace(page, 'g'); await tap(page, '#rv-g'); const h = await page.textContent('h1'); await page.evaluate(() => store({ ...draft(here()), items: [...here().items, 'x-plank', 'x-goblet-squat'] })); await page.reload();
  await expect(page.locator('h1')).toHaveText(h); await expect(page.locator('#recwhy')).toBeVisible(); await tap(page, '#keepplan'); await page.fill('#rname', 'Mine'); await tap(page, '#savesaved'); await expect(page.locator('h1')).toHaveText('Mine'); await tap(page, '#back');
  await expect(page.locator('[id^=sv-]')).toContainText('Mine'); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('everything worked yesterday says to rest, and the recap card can show too', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 6, 2, 18)); await page.reload(); await seed(page, [[-5, 'Chest', 'Back', 'Legs', 'Arms', 'Core', 'Shoulders'], [3, 'Chest']]); await toPlace(page, 'g'); await expect(page.locator('#rec-g')).toContainText('take it easy or rest'); await expect(page.locator('#recapcard')).toBeVisible();
});

test('the card only says free weights when there are no machines left in it', async ({ page }) => {
  await seed(page, [], { ss: 1, ssf: 1 }); await page.evaluate(() => { const { id, ...c } = places()[0]; put('collections', id, { ...c, items: ['x-chest-press-machine', 'x-lat-pulldown', 'x-leg-press'] }); render(); });
  await toPlace(page, 'g'); await expect(page.locator('#rec-g')).not.toContainText('ree weights'); await toPlace(page, 'h'); await expect(page.locator('#rec-h')).toContainText('free weights only');
});
