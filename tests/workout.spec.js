// Workouts: starting, finishing, reopening, ones left open, and how they show in History and backups.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const places = { h: { name: 'Home', items: ['x-biceps-curl'], kit: null, at: 1 }, g: { name: 'Gym', items: ['x-leg-press'], kit: null, at: 2 } };
const old = new Date(2026, 5, 1, 9).getTime();
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'h' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const log = async (page, id) => { await page.tap('#b-x-' + id); await page.tap('#op1'); await page.tap('#op1'); };
const minutes = async (page, n) => { await page.clock.fastForward(n * 60000 - 2000); await page.clock.runFor(2000); };

test('a workout runs from the start screen to History', async ({ page }) => {
  await seed(page);
  await toPlace(page, 'g'); await page.tap('#go-g'); await expect(page.locator('#mins')).toHaveText('Just started'); await expect(page.locator('#finish')).toHaveText('Cancel');
  await expect(page.locator('.box')).toHaveCount(1);
  await log(page, 'leg-press'); await minutes(page, 24);
  await expect(page.locator('#mins')).toHaveText('24 min');
  await page.reload(); await expect(page.locator('h1')).toHaveText('Gym'); await expect(page.locator('#today')).toContainText('1 set');
  await page.tap('#finish'); await expect(page.locator('.top')).toContainText('24 min, 1 set, 1 exercise');
  await page.tap('#keep'); await log(page, 'leg-press'); await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter');
  await expect(page.locator('#saved')).toContainText('Gym workout saved, 2 sets');
  await toPlace(page, 'g'); await expect(page.locator('.setup')).toContainText('Last workout today'); await toPlace(page, 'h'); await expect(page.locator('.setup')).toContainText('No workouts yet');
  await page.tap('#t-history'); await expect(page.locator('.dh')).toHaveText(/Today\s*Gym, 2 sets, 24 min/);
  await page.tap('.day'); await page.tap('.chips button'); await page.tap('#pr'); await page.tap('#saveset');
  await expect(page.locator('.chips button').first()).toHaveText('20 kg × 11');
});

test('a finished workout can be reopened, and an empty one leaves nothing behind', async ({ page }) => {
  await seed(page);
  await toPlace(page, 'h'); await page.tap('#go-h'); await log(page, 'biceps-curl'); await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter');
  await page.tap('#reopen'); await expect(page.locator('#today')).toContainText('1 set');
  await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter'); await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#finish');
  await expect(page.locator('#first')).toBeVisible();
  expect(Object.values(await get(page, 'workouts')).map(w => [w.p, w.end > 0])).toEqual([['h', true]]);
});

test('a workout left for four hours finishes at its last set', async ({ page }) => {
  await seed(page);
  await toPlace(page, 'h'); await page.tap('#go-h'); await log(page, 'biceps-curl'); await minutes(page, 30); await log(page, 'biceps-curl');
  await minutes(page, 239); await expect(page.locator('#today')).toBeVisible();
  await minutes(page, 2); await expect(page.locator('#saved')).toContainText('Home workout saved, 2 sets'); await expect(page.locator('#reopen')).toHaveCount(0);
  await page.tap('#t-history'); await expect(page.locator('.dh')).toContainText('Home, 2 sets, 30 min');
  // One with no sets is simply dropped, also when the app was closed meanwhile.
  await page.tap('#t-home'); await toPlace(page, 'g'); await page.tap('#go-g'); await page.goto('about:blank'); await minutes(page, 300); await page.goto('./');
  await expect(page.locator('#first')).toBeVisible(); expect(Object.keys(await get(page, 'workouts'))).toHaveLength(1);
});

test('sets logged before workouts existed stay in History, by day and place', async ({ page }) => {
  const s = (p, ex, t) => ({ p, ex, n: ex, w: 10, r: 8, u: 'kg', t: old + t });
  await seed(page, { 'day.2026-06-01': { a: s('h', 'x-biceps-curl', 0), b: s('g', 'x-leg-press', 5), c: s('h', 'x-biceps-curl', 9) } });
  await toPlace(page, 'h'); await expect(page.locator('.setup')).toContainText('Last workout Mon');
  await page.tap('#t-history'); await expect(page.locator('.dh small')).toHaveText(['Gym, 1 set ›', 'Home, 2 sets ›']);
  await page.tap('.day >> nth=0'); await page.tap('.chips button'); await page.tap('#delset'); await expect(page.locator('main')).toContainText('No sets left');
  await page.tap('#toast button'); await expect(page.locator('.chips button')).toHaveCount(1);
});

test('sets are logged from an exercise page only during a workout that has it', async ({ page }) => {
  await seed(page, { 'day.2026-06-01': { a: { p: 'g', ex: 'x-leg-press', n: 'Leg press', w: 10, r: 8, u: 'kg', t: old } } });
  const open = async () => { await page.tap('#t-history'); await page.tap('#by-ex'); await page.tap('#r-x-leg-press'); };
  await open(); await expect(page.locator('#nolog')).toHaveText('Start a workout to log this');
  await page.tap('#back'); await page.tap('#t-home'); await toPlace(page, 'h'); await page.tap('#go-h'); await open(); await expect(page.locator('#nolog')).toHaveText('Not one of your exercises at Home');
  await page.tap('#back'); await page.tap('#t-home'); await page.tap('#finish'); await toPlace(page, 'g'); await page.tap('#go-g'); await open(); await page.tap('#logthis');
  await page.tap('#op1'); await page.tap('#op1'); await expect(page.locator('#today')).toContainText('1 set');
});

test('backups carry workouts, and restoring never starts or ends one', async ({ page }) => {
  await seed(page);
  await toPlace(page, 'h'); await page.tap('#go-h'); await log(page, 'biceps-curl'); await minutes(page, 10); await log(page, 'biceps-curl');
  await page.tap('#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]);
  const file = { name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(await d.path()) };
  await page.setInputFiles('#file', file); await page.tap('#restore'); await page.tap('#t-home'); await expect(page.locator('#today')).toContainText('2 sets');
  await page.evaluate(() => Object.keys(localStorage).forEach(k => localStorage.removeItem(k))); await page.goto('./'); await page.reload();
  await page.setInputFiles('#file', file); await page.tap('#restore'); await expect(page.locator('#first')).toBeVisible();
  await page.tap('#t-history'); await expect(page.locator('.dh')).toContainText('Home, 2 sets, 10 min');
});

test('finishing long after the last set ends the workout at that set', async ({ page }) => {
  await seed(page);
  await toPlace(page, 'h'); await page.tap('#go-h'); await log(page, 'biceps-curl'); await minutes(page, 20); await log(page, 'biceps-curl'); await minutes(page, 25);
  await page.tap('#finish'); await expect(page.locator('#mins')).toHaveText('45 min');
  await minutes(page, 10); await expect(page.locator('#mins')).toHaveText('20 min');
  await page.tap('#done'); await page.press('#edone', 'Enter'); await page.tap('#t-history'); await expect(page.locator('.dh')).toContainText('Home, 2 sets, 20 min');
  // Reopened and carried on, it counts up to the finish again.
  await page.tap('#t-home'); await page.tap('#reopen'); await log(page, 'biceps-curl'); await page.tap('#finish'); await expect(page.locator('#mins')).toHaveText('55 min');
  await page.tap('#done'); await page.press('#edone', 'Enter'); await page.tap('#t-history'); await expect(page.locator('.dh')).toContainText('Home, 3 sets, 55 min');
});
