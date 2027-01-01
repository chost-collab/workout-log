// QA checks of favourites and calorie estimates. All body details here are made up.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const me = { main: { h: 180, w: 80, u: 'kg', y: 1996, sex: 'm' } };
const favourites = { 'x-leg-press': { at: 1 }, 'x-leg-curl': { at: 2 }, 'x-lat-pulldown': { at: 3 } };
const gym = { name: 'Gym', items: ['x-leg-press', 'x-leg-curl', 'x-lat-pulldown', 'x-push-up'], kit: null, at: 2 };
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { g: gym }, prefs: { main: { unit: 'kg', place: 'g' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const log = async page => { await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); };
const minutes = async (page, n) => { await page.clock.fastForward(n * 60000 - 2000); await page.clock.runFor(2000); };
const hour = async page => { await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await minutes(page, 60); await log(page); };
const openDetails = async page => { await page.tap('#t-settings'); await page.tap('#details'); };

/* ---------- bugs that were fixed ---------- */

test('looking at your details, then switching to lb, does not turn 80 kg into 80 lb', async ({ page }) => {
  await seed(page, { me }); await openDetails(page); await page.tap('#back');
  await page.tap('#u-lb'); await page.tap('#details');
  expect(Number(await page.inputValue('#me-w'))).toBeCloseTo(176.5, 0);
  await page.tap('#saveme'); await expect(page.locator('#u-lb')).toBeVisible(); expect(await get(page, 'me')).toEqual(me);
});

test('a quick double tap on a star in Favourites only takes off that one', async ({ page }) => {
  await seed(page, { favourites }); await toPlace(page, 'g'); await page.tap('#go-g');
  const b = await page.locator('#st-x-leg-press').boundingBox();
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('#toast')).toBeVisible(); expect(Object.keys(await get(page, 'favourites'))).toContain('x-leg-curl');
});

test('restoring a backup made during a workout keeps the calories it was finished with', async ({ page }) => {
  await seed(page, { me }); await hour(page);
  await page.tap('#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]), buffer = fs.readFileSync(await d.path());
  await page.tap('#t-home'); await page.tap('#finish'); await page.tap('#ef-max'); await minutes(page, 40); await page.tap('#done'); await page.press('#edone', 'Enter');
  await page.tap('#t-history'); await expect(page.locator('.day .cal')).toHaveText('About 450 calories');
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer }); await page.tap('#restore'); await expect(page.locator('dialog')).toBeHidden();
  await expect(page.locator('.day .cal')).toHaveText('About 450 calories', { timeout: 1000 });
});

test('a unit typed after a number does not turn the box into NaN', async ({ page }) => {
  await seed(page); await openDetails(page); await page.fill('#me-h', '180 cm'); await page.fill('#me-w', '80kg'); await page.tap('#sex-f');
  expect([await page.inputValue('#me-h'), await page.inputValue('#me-w')].join()).not.toContain('NaN');
});

/* ---------- working today, and must stay that way ---------- */

test('starring one exercise while another asks for a weight logs nothing', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#st-x-leg-curl');
  await expect(page.locator('#today')).toContainText('No sets yet'); expect(Object.keys(await get(page, 'favourites'))).toEqual(['x-leg-curl']);
});

test('taking off a favourite can be undone after switching filter', async ({ page }) => {
  await seed(page, { favourites }); await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#st-x-leg-press'); await page.tap('#pt-Legs'); await page.tap('#toast button');
  await expect(page.locator('#st-x-leg-press')).toHaveAttribute('aria-pressed', 'true'); await expect(page.locator('.box')).toHaveCount(2);
});

test('favourites from a deleted place do not get in the way of another', async ({ page }) => {
  await seed(page, { collections: { g: gym, h: { name: 'Home', items: ['x-biceps-curl'], kit: null, at: 1 } }, favourites });
  await toPlace(page, 'g'); await page.tap('#ed-g'); await page.tap('#delplace'); await page.waitForSelector('#first'); await toPlace(page, 'h'); await page.tap('#go-h');
  await expect(page.locator('.parts [aria-pressed=true]')).toHaveText('All'); await expect(page.locator('.box')).toHaveCount(1);
});

test('a reopened workout remembers how hard it was, and one left open still counts as Normal', async ({ page }) => {
  await seed(page, { me }); await hour(page); await page.tap('#finish'); await page.tap('#ef-hard'); await page.tap('#done'); await page.press('#edone', 'Enter');
  await expect(page.locator('#saved')).toContainText('about 370 calories'); await page.tap('#reopen');
  await page.tap('#finish'); await expect(page.locator('#ef-hard')).toHaveAttribute('aria-pressed', 'true');
  await minutes(page, 241); await expect(page.locator('#saved')).toContainText('about 260 calories');
});

test('details being typed when the workout finishes by itself are kept and can be saved', async ({ page }) => {
  await seed(page); await hour(page); await page.tap('#finish'); await page.tap('#seecal');
  await page.fill('#me-h', '180'); await page.fill('#me-w', '80'); await page.fill('#me-y', '1996'); await page.tap('#sex-m'); await minutes(page, 241);
  await page.tap('#saveme'); await expect(page.locator('#first')).toBeVisible(); expect(await get(page, 'me')).toEqual(me);
});
