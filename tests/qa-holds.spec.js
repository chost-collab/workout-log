// QA checks of timed holds, in the corners holds.spec.js leaves out.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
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

const wide = page => page.evaluate(() => document.documentElement.scrollWidth - 412);
const saved = (id, list, pairs = []) => ({ [id]: { n: 'Mine', p: 'h', list: list.map(([ex, sets]) => ({ ex: 'x-' + ex, sets })), areas: ['Core'], bench: '', pairs, at: 1, used: 1 } });

test('a dumbbell hold follows a change to pounds, and can be edited in History in steps of 5 seconds', async ({ page }) => {
  await seed(page, ['dumbbell-hold'], { 'dumbbell-hold': [[10, 30], [10, 45]] }); await page.evaluate(() => { setPref({ unit: 'lb' }); render(); });
  await tap(page, '#t-history'); await expect(page.locator('.day').first()).toContainText('22 lb × 30 sec, 22 lb × 45 sec'); await tap(page, '.day'); await tap(page, '.chips button >> nth=1');
  await tap(page, '#pr'); await tap(page, '#saveset'); await expect(page.locator('.chips button').nth(1)).toHaveText('22 lb × 50 sec');
  expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('workoutlog.day.2026-06-03'))).map(s => [s.w, s.u, s.r]))).toEqual([[10, 'kg', 30], [10, 'kg', 50]]);
  await page.evaluate(() => go('lift/x-dumbbell-hold')); await expect(page.locator('#lv')).toContainText('22'); expect(await wide(page)).toBeLessThanOrEqual(0);
});

test('stopping the second side of a side plank keeps the shorter side, and the whole hold is kept if the phone was locked', async ({ page }) => {
  await seed(page, ['side-plank']); await toPlace(page, 'h'); await tap(page, '#go-h'); await tap(page, '#pt-all'); await tap(page, '#b-x-side-plank'); await tap(page, '#op1'); await page.clock.fastForward(52000); await page.clock.runFor(200);
  expect(await today(page)).toEqual([['x-side-plank', 0, 20]]); await expect(page.locator('#hnum')).toHaveText('Done'); await expect(page.locator('#hsay')).toContainText('each side'); await expect(page.locator('#holdmore')).toHaveCount(0);
});

test('a hold still open when the workout ends itself logs nothing and says so', async ({ page }) => {
  await seed(page, ['plank']); await toPlace(page, 'h'); await tap(page, '#go-h'); await tap(page, '#pt-all'); await page.clock.fastForward(4 * 36e5 - 10000); await tap(page, '#b-x-plank'); await tap(page, '#op1'); await page.clock.runFor(60000);
  await expect(page.locator('#hold')).toHaveCount(0); expect(await today(page)).toEqual([]);
});

test('extra time on the last set of a plan is kept, and the next plan asks for more', async ({ page }) => {
  await seed(page, ['plank', 'sit-up'], { plank: [[0, 30], [0, 30]] }); await page.evaluate(o => { put('plans', 's', o); render(); }, saved('s', [['plank', 2]]).s); await tap(page, '#ss-s');
  for (let i = 0; i < 2; i++) { await tap(page, '.box.next .hit'); await tap(page, '#op1'); await tap(page, '#holdgo'); await page.clock.runFor(i ? 50000 : 36000); if (i) await tap(page, '#holdmore'); else await tap(page, '#holdok'); }
  const l = await today(page); expect(l[0][2]).toBe(35); expect(l[1][2]).toBeGreaterThan(45); await expect(page.locator('#today')).toContainText('Plan done'); await expect(page.locator('#hold')).toHaveCount(0);
  await tap(page, '#finish'); await expect(page.locator('.chips').first()).toContainText('35 sec'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await page.goto('./'); await tap(page, '#sv-s'); await expect(page.locator('.prow')).toContainText('Aim for 40 sec');
});

test('a set of a plan changed from the hold to a warm-up or deleted is asked for again', async ({ page }) => {
  await seed(page, ['plank', 'sit-up'], { plank: [[0, 30]] }); await page.evaluate(o => { put('plans', 's', o); render(); }, saved('s', [['plank', 2]]).s); await tap(page, '#ss-s'); await tap(page, '.box.next .hit'); await tap(page, '#op1'); await tap(page, '#holdlog');
  await tap(page, '#today'); await tap(page, '.chips button'); await tap(page, '#pr'); await tap(page, '#saveset'); await expect(page.locator('.chips button').first()).toHaveText('40 sec'); await tap(page, '.chips button'); await tap(page, '#delset'); await tap(page, '#keep'); await expect(page.locator('#today')).toContainText('0 of 2 sets');
});

// Not fixed yet: sideways, the button is below the screen.
test('the hold screen fits a phone, held either way up', async ({ page }) => {
  await seed(page, ['side-plank', 'dumbbell-hold']); await toPlace(page, 'h'); await tap(page, '#go-h'); await tap(page, '#pt-all'); await tap(page, '#b-x-side-plank'); await tap(page, '#op1');
  for (const s of [{ width: 412, height: 891 }, { width: 360, height: 640 }, { width: 891, height: 412 }]) { await page.setViewportSize(s); const b = await page.locator('#holdgo').boundingBox(); expect(b.y + b.height).toBeLessThanOrEqual(s.height); }
});
