// QA checks of planned workouts: fixing mistakes, undo, swaps, and closing the app midway.
// Tests marked `test.fail` describe a known bug. Once it is fixed, change `test.fail` to `test` in the same commit.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 4, 12, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const places = {
  h: { name: 'Home', items: ['x-hammer-curl', 'x-push-up'], kit: { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: [] }, at: 1, seen: 99 },
  g: { name: 'Gym', items: ['chest-press-machine', 'incline-dumbbell-press', 'pec-fly-machine', 'lat-pulldown', 'seated-cable-row', 'machine-row', 'assisted-pull-up', 'leg-press'].map(i => 'x-' + i), kit: null, at: 2 },
};
// Earlier workouts: past([place, plan or null, [exercise, weight, ...reps], ...], ...), the first one on 1 May and one more each day.
const past = (...list) => { const o = { workouts: {} }; list.forEach(([p, plan, ...exs], i) => { const at = new Date(2026, 4, i + 1, 9).getTime(), id = 'old' + i, day = o[`day.2026-05-0${i + 1}`] = {}; o.workouts[id] = { p, n: p, at, end: at + 3e6, ...(plan ? { plan } : {}) }; let n = 0; for (const [e, w, ...reps] of exs) for (const r of reps) day[id + n] = { p, s: id, ex: 'x-' + e, n: e, w, r, u: 'kg', t: at + n++ * 1e5 }; }); return o; };
const chest = 'chest-press-machine', history = past(['g', null, [chest, 40, 12, 12, 12], ['lat-pulldown', 50, 10, 9, 8], ['seated-cable-row', 40, 7, 7, 6]]);
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'g' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const live = async page => Object.values(await get(page, 'workouts')).find(w => !w.end);
// Buttons that bring up another page ignore quick extra taps, so wait like a person would.
const tap = async (page, s) => { await page.tap(s); await page.waitForTimeout(900); };
const plan = async (page, place, ...areas) => { await toPlace(page, place); await tap(page, '#pl-' + place); for (const a of areas) await page.tap('#ar-' + a); await tap(page, '#makeplan'); };
const start = async page => { await seed(page, history); await plan(page, 'g', 'Chest', 'Back'); await tap(page, '#startplan'); await tap(page, '.rec'); };
const log = async (page, id) => { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#op1'); await tap(page, '#op1'); };
const typed = async (page, id, r, w) => { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#ot'); await page.fill('#vr', String(r)); await page.fill('#vw', String(w)); await tap(page, '#logother'); };
const openSet = async page => { await page.clock.runFor(6500); await tap(page, '#today'); await page.tap('.chips button'); };
const box = (page, id) => page.locator('#b-x-' + id), today = page => page.locator('#today');
const order = async page => (await live(page)).plan.list.map(q => q.ex.slice(2)).slice(0, 3);

/* ---------- found and fixed ---------- */

test('correcting a mistyped set corrects the weight suggested next', async ({ page }) => {
  await start(page); await typed(page, chest, 10, 100); await expect(box(page, chest)).toContainText('Set 2 of 3Try 100 kg');
  await openSet(page); await page.fill('#vw', '40'); await page.tap('#saveset'); await tap(page, '#back');
  await expect(box(page, chest)).toContainText('Set 2 of 3Try 40 kg', { timeout: 1000 });
});

test('deleting a mistyped set brings back the weight the plan had', async ({ page }) => {
  await start(page); await typed(page, chest, 10, 100);
  await openSet(page); await page.tap('#delset'); await tap(page, '#back');
  await expect(box(page, chest)).toContainText('3 setsTry 42.5 kg', { timeout: 1000 });
});

test('the plan does not promise one more set when there are already four', async ({ page }) => {
  await seed(page, past(['h', null, ['push-up', 0, 15, 15, 15, 15], ['hammer-curl', 15, 15, 15, 15, 15]])); await plan(page, 'h', 'Chest', 'Arms');
  await expect(page.locator('#p-x-push-up')).toContainText('4 sets'); expect(await page.locator('main').innerText()).not.toContain('One more set');
});

/* ---------- working today, and must stay that way ---------- */

test('undo after choosing what is next takes the set back and restores the plan', async ({ page }) => {
  await start(page); const before = await order(page); for (let i = 0; i < 3; i++) await log(page, chest);
  await tap(page, '#nx-x-seated-cable-row'); expect((await order(page))[1]).toBe('seated-cable-row');
  await page.tap('#toast button'); await expect(box(page, chest)).toContainText('Set 3 of 3'); expect(await order(page)).toEqual(before);
});

test('swapping away and back again keeps count of every set', async ({ page }) => {
  await start(page); await log(page, 'lat-pulldown'); await tap(page, '#sx-x-lat-pulldown'); await tap(page, '#to-x-assisted-pull-up'); await log(page, 'assisted-pull-up');
  await expect(today(page)).toContainText('2 of 18 sets'); await tap(page, '#sx-x-assisted-pull-up'); await tap(page, '#to-x-lat-pulldown');
  await expect(box(page, 'lat-pulldown')).toContainText('Set 2 of 2'); await expect(today(page)).toContainText('2 of 18 sets');
  await tap(page, '#sx-x-lat-pulldown'); await tap(page, '#leaveout'); await expect(today(page)).toContainText('2 of 17 sets');
});

test('extra sets after an exercise is done do not count towards the plan', async ({ page }) => {
  await start(page); for (let i = 0; i < 3; i++) await log(page, chest); await tap(page, '#back'); await log(page, chest);
  await expect(page.locator('h1')).toHaveText('Gym'); await expect(box(page, chest)).toContainText('✓ Done'); await expect(today(page)).toContainText('3 of 18 sets');
});

test('closing the app while swapping or choosing what is next loses nothing', async ({ page }) => {
  await start(page); await log(page, chest); await tap(page, '#different'); await page.reload(); await expect(page.locator('h1')).toHaveText('What’s next?');
  await tap(page, '#nx-x-incline-dumbbell-press'); await tap(page, '#sx-x-lat-pulldown'); await page.reload(); await expect(page.locator('h1')).toHaveText('Swap Lat pulldown');
  await tap(page, '#to-x-assisted-pull-up'); expect(await order(page)).toEqual(['incline-dumbbell-press', chest, 'assisted-pull-up']); await expect(today(page)).toContainText('1 of 18 sets');
});

test('a planned workout left for four hours finishes, even from the swap page', async ({ page }) => {
  await start(page); await log(page, chest); await tap(page, '#sx-x-lat-pulldown'); await page.clock.fastForward(4.1 * 36e5); await page.clock.runFor(3000);
  await expect(page.locator('#first')).toBeVisible(); await expect(page.locator('#saved')).toContainText('1 set');
});

test('restoring an older backup leaves the planned workout going on alone', async ({ page }) => {
  await start(page); await log(page, chest); const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => A.backup())]), buffer = fs.readFileSync(await d.path());
  await log(page, chest); const before = await live(page);
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer }); await page.tap('#restore'); await expect(page.locator('dialog')).toBeHidden();
  expect(await live(page)).toEqual(before); await expect(box(page, chest)).toContainText('Set 3 of 3');
});

test('deleting a set that made the plan drop one, then undo, puts the plan back as it was', async ({ page }) => {
  await start(page); await typed(page, chest, 6, 42.5); await typed(page, chest, 6, 40); await tap(page, '#back'); const before = (await live(page)).plan; await expect(today(page)).toContainText('2 of 17 sets');
  await openSet(page); await page.tap('#delset'); expect((await live(page)).plan).not.toEqual(before); await page.tap('#toast button'); expect((await live(page)).plan).toEqual(before);
  await tap(page, '#back'); await openSet(page); await page.fill('#vr', '9'); await page.tap('#saveset'); await tap(page, '#back'); await expect(today(page)).toContainText('2 of 18 sets');
});

/* ---------- found and fixed ---------- */

test('a set corrected in History counts when the workout is reopened', async ({ page }) => {
  await start(page); await typed(page, chest, 10, 100); await page.tap('#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter');
  await page.tap('#t-history'); await page.tap('.day >> nth=0'); await page.tap('.chips button'); await page.fill('#vw', '40'); await page.tap('#saveset'); await page.tap('#back'); await page.tap('#t-home'); await page.tap('#reopen');
  await expect(box(page, chest)).toContainText('Set 2 of 3'); await expect(box(page, chest)).toContainText('Try 40 kg', { timeout: 1000 });
});
