// Adding another exercise at the end of a planned workout.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
test.setTimeout(60000); // these log a whole workout
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const gym = ['chest-press-machine', 'incline-dumbbell-press', 'pec-fly-machine', 'lat-pulldown', 'seated-cable-row', 'machine-row', 'assisted-pull-up', 'leg-press'].map(i => 'x-' + i);
const places = { h: { name: 'Home', items: ['x-biceps-curl', 'x-hammer-curl', 'x-overhead-triceps-extension', 'x-push-up'], kit: { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: [] }, at: 1, seen: 99 }, g: { name: 'Gym', items: [...gym, 'u-mine1'], kit: null, at: 2 } };
const old = new Date(2026, 5, 1, 9).getTime();
const sets = (p, ex, w, ...reps) => Object.fromEntries(reps.map((r, i) => [ex.slice(2) + i, { p, s: 'old1', ex, n: ex, w, r, u: 'kg', t: old + i * 1e5 }]));
const history = { 'day.2026-06-01': { ...sets('g', 'x-chest-press-machine', 40, 12, 12, 12), ...sets('g', 'x-lat-pulldown', 50, 10, 9, 8), ...sets('g', 'x-seated-cable-row', 40, 7, 7, 6), ...sets('g', 'x-assisted-pull-up', 30, 12, 12, 12) }, workouts: { old1: { p: 'g', n: 'Gym', at: old, end: old + 3e6 } } };
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, exercises: { 'u-mine1': { name: 'My rope thing', body: 0, kit: '', inc: 2.5, part: 'Back' } }, prefs: { main: { unit: 'kg', place: 'h' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const live = async page => Object.values(await get(page, 'workouts')).find(w => !w.end);
// Buttons that bring up another page ignore quick extra taps, so wait like a person would.
const calm = page => page.waitForTimeout(900);
const tap = async (page, s) => { await page.tap(s); await calm(page); };
const plan = async (page, place, areas, min = 0) => { await toPlace(page, place); await tap(page, '#pl-' + place); for (const a of areas) await page.tap('#ar-' + a); await page.tap('#li-' + min); await tap(page, '#makeplan'); };
const log = async (page, id, r = 1, w = 1) => { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#op' + r); await page.tap('#op' + w); await calm(page); };

// Finishes one planned exercise after another, taking the plan's own next one, until the offer shows.
const nextId = page => page.locator('.box.next .hit').first().getAttribute('data-id');
const doOne = async page => { const id = (await nextId(page)).slice(2); for (let i = 0; i < 6; i++) { await log(page, id); if (page.url().endsWith('#next')) return; if (!await page.locator('.box.next').count() || (await nextId(page)).slice(2) !== id) return; } };
const toLast = async page => { for (let i = 0; i < 9 && !await page.locator('#more').count(); i++) { if (page.url().endsWith('#next')) { await tap(page, '.recs .rec'); continue; } await doOne(page); } };
const begin = async (page, place, areas) => { await plan(page, place, areas); await tap(page, '#startplan'); if (page.url().endsWith('#next')) await tap(page, '.recs .rec'); };

test('the last exercise offers another, every time, and after the plan is done', async ({ page }) => {
  await seed(page, history); await begin(page, 'g', ['Chest']); await expect(page.locator('#more')).toHaveCount(0);
  await toLast(page); await expect(page.locator('#more')).toContainText('This is your last exercise'); const before = (await live(page)).plan.list.map(q => q.ex);
  await tap(page, '#addmore'); await expect(page.locator('h1')).toHaveText('Add another exercise'); const offered = await page.locator('.row.add').evaluateAll(l => l.map(e => e.dataset.id)); expect(offered.filter(id => before.includes(id))).toEqual([]);
  await expect(page.locator('#ad-x-lat-pulldown')).toContainText('min more'); await tap(page, '#ad-x-lat-pulldown'); await expect(page.locator('#toast')).toContainText('Added Lat pulldown'); await expect(page.locator('#more')).toHaveCount(0);
  await page.tap('#toast button'); expect((await live(page)).plan.list.map(q => q.ex)).toEqual(before); await expect(page.locator('#more')).toBeVisible();
  await tap(page, '#addmore'); await tap(page, '#ad-x-lat-pulldown'); await page.reload(); expect((await live(page)).plan.list.map(q => q.ex)).toEqual([...before, 'x-lat-pulldown']);
  await toLast(page); await expect(page.locator('#more')).toContainText('This is your last exercise'); await doOne(page); await expect(page.locator('#more')).toContainText('You’ve finished your plan');
  await tap(page, '#addmore'); await tap(page, '#ad-x-leg-press'); await expect(page.locator('#more')).toContainText('This is your last exercise'); await expect(page.locator('#b-x-leg-press')).toBeVisible();
  await page.tap('#pt-all'); await expect(page.locator('#more')).toHaveCount(0);
});

test('when everything here is in the workout, it says so', async ({ page }) => {
  await seed(page, { collections: { ...places, h: { ...places.h, items: ['x-biceps-curl', 'x-overhead-triceps-extension'] } } }); await begin(page, 'h', ['Arms']);
  await toLast(page); await tap(page, '#addmore'); await expect(page.locator('#norec')).toHaveText('Every exercise at Home is already in this workout.'); await tap(page, '#back'); await expect(page.locator('#more')).toBeVisible();
});

test('changing or deleting a set of an added exercise works its plan out again', async ({ page }) => {
  await seed(page, history); await begin(page, 'g', ['Chest']); await toLast(page); await tap(page, '#addmore'); await tap(page, '#ad-x-lat-pulldown');
  const item = async () => (await live(page)).plan.list.find(q => q.ex === 'x-lat-pulldown'), start = await item(); expect(start).toMatchObject({ w: 50, sets: 3 });
  await page.tap('#b-x-lat-pulldown'); await page.tap('#setgo'); await page.tap('#ot'); await page.fill('#vw', '100'); await page.fill('#vr', '10'); await page.tap('#logother'); await calm(page); expect((await item()).w).toBe(100);
  await tap(page, '#finish'); await page.locator('.chips button', { hasText: '100 kg' }).tap(); await page.fill('#vw', '50'); await page.tap('#saveset'); expect((await item()).w).toBe(50);
  await page.locator('.chips button', { hasText: '50 kg' }).last().tap(); await page.tap('#delset'); expect(await item()).toEqual(start); expect((await live(page)).plan.log.every(o => o.w !== 100)).toBe(true);
});

test('an added exercise shows in History and Progress, with why its weight changed', async ({ page }) => {
  await seed(page, history); await begin(page, 'g', ['Back']); await toLast(page); await tap(page, '#addmore'); await tap(page, '#ad-x-chest-press-machine');
  for (let i = 0; i < 9 && !(await page.locator('#more').count() && /finished/.test(await page.textContent('#more'))); i++) { if (page.url().endsWith('#next')) await tap(page, '.recs .rec'); else await doOne(page); }
  await tap(page, '#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await page.tap('#t-progress'); const row = page.locator('[id^=ch-]').filter({ hasText: 'Chest press' });
  await expect(row).toContainText('40 to 42.5 kg'); await expect(row).toContainText('You hit every rep, so it went up');
  await page.tap('#t-history'); await page.tap('.day >> nth=0'); await expect(page.locator('main')).toContainText('Chest press machine');
});

test('a backup keeps a very long plan whole', async ({ page }) => {
  const list = await page.evaluate(() => LIB.map(x => ({ ex: x.id, sets: 4, first: 4, w: 10, u: 'kg', aim: 8, why: 'same' }))), log = list.flatMap((q, i) => [0, 1, 2, 3].map(n => ({ s: 's' + i + '-' + n, w: 10, u: 'kg', aim: 8, to: 10, next: 8, sets: 4, why: 'same' })));
  await seed(page, { workouts: { long: { p: 'g', n: 'Gym', at: old, end: old + 3e6, plan: { areas: ['Chest'], limit: 0, list, start: list, swaps: [], log } } } });
  expect(await page.evaluate(() => { const p = readBackup(backupText()).workouts.long.plan; return [p.list.length, p.start.length, p.log.length]; })).toEqual([125, 125, 500]);
});
