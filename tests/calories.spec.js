// Calorie estimates. All the details here are made up.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const me = { main: { h: 180, w: 80, u: 'kg', y: 1996, sex: 'm' } }; // rests at 10*80 + 6.25*180 - 5*30 + 5 = 1780 a day
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { g: { name: 'Gym', items: ['x-leg-press'], kit: null, at: 2 } }, prefs: { main: { unit: 'kg', place: 'g' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const log = async page => { await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); };
const minutes = async (page, n) => { await page.clock.fastForward(n * 60000 - 2000); await page.clock.runFor(2000); };
const type = async (page, h, w, y) => { await page.fill('#me-h', h); await page.fill('#me-w', w); await page.fill('#me-y', y); };

test('details are asked for from the Finish page, checked, and bring back calories', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await minutes(page, 29); await log(page); await page.tap('#finish');
  await page.tap('#seecal'); await type(page, '18', '80,5', '96'); await page.tap('#saveme');
  await expect(page.locator('.err')).toHaveCount(3); expect(await get(page, 'me')).toEqual({});
  await type(page, '180', '80,5', '1996'); await page.tap('#sex-x'); await page.tap('#saveme');
  await expect(page.locator('#cal')).toHaveText(/^About \d+ calories$/); await expect(page.locator('#done')).toBeVisible();
  expect((await get(page, 'me')).main).toEqual({ h: 180, w: 80.5, u: 'kg', y: 1996, sex: 'x' });
});

test('calories follow the effort, and are kept with the workout', async ({ page }) => {
  await seed(page, { me }); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await page.tap('#finish');
  await expect(page.locator('#cal')).toHaveText('Too short to estimate yet'); await page.tap('#keep');
  await minutes(page, 60); await log(page); await page.tap('#finish');
  await expect(page.locator('#cal')).toHaveText('About 260 calories'); await expect(page.locator('#ef-normal')).toHaveAttribute('aria-pressed', 'true');
  await page.tap('#ef-hard'); await expect(page.locator('#cal')).toHaveText('About 370 calories');
  await page.tap('#ef-max'); await expect(page.locator('#cal')).toHaveText('About 450 calories'); await page.reload(); await expect(page.locator('#cal')).toHaveText('About 450 calories');
  await page.tap('#done'); await page.press('#edone', 'Enter'); await expect(page.locator('#saved')).toContainText('Gym workout saved, about 450 calories');
  await page.tap('#t-settings'); await page.tap('#details'); await page.tap('#dropme'); expect(await get(page, 'me')).toEqual({});
  await page.tap('#t-history'); await expect(page.locator('.day .cal')).toHaveText('About 450 calories');
});

test('reopening works the calories out again', async ({ page }) => {
  await seed(page, { me }); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await minutes(page, 30); await log(page); await page.tap('#finish'); await page.tap('#ef-hard'); await page.tap('#done'); await page.press('#edone', 'Enter');
  await expect(page.locator('#saved')).toContainText('about 190 calories'); await page.tap('#reopen'); await minutes(page, 30); await log(page); await page.tap('#finish');
  await expect(page.locator('#cal')).toHaveText('About 370 calories');
});

test('a workout that finishes itself counts as Normal, up to its last set', async ({ page }) => {
  await seed(page, { me }); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await minutes(page, 60); await log(page); await page.tap('#finish'); await page.tap('#ef-max'); await minutes(page, 241);
  await expect(page.locator('#saved')).toContainText('about 260 calories');
});

test('older workouts with minutes get an estimate, and ones without get none', async ({ page }) => {
  const t = new Date(2026, 5, 1, 9).getTime(), s = (at, w) => ({ p: 'g', ex: 'x-leg-press', n: 'Leg press', w: 10, r: 8, u: 'kg', t: at, ...(w && { s: w }) });
  await seed(page, { me, workouts: { w1: { p: 'g', n: 'Gym', at: t, end: t + 36e5 } }, 'day.2026-06-01': { a: s(t + 1000, 'w1') }, 'day.2026-05-30': { b: s(t - 2 * 864e5) } });
  await page.tap('#t-history'); await expect(page.locator('.day')).toHaveCount(2); await expect(page.locator('.cal')).toHaveText(['About 260 calories']);
});

test('pounds are converted, and looking at the page does not change the weight', async ({ page }) => {
  await seed(page, { me: { main: { ...me.main, w: 80.3 } } }); await page.tap('#t-settings'); await page.tap('#u-lb'); await page.tap('#details');
  await expect(page.locator('#me-w')).toHaveValue('177'); await page.tap('#saveme'); expect((await get(page, 'me')).main).toEqual({ ...me.main, w: 80.3 });
  await page.tap('#details'); await page.fill('#me-w', '180'); await page.tap('#saveme'); await expect(page.locator('#details')).toBeVisible(); expect((await get(page, 'me')).main).toMatchObject({ w: 180, u: 'lb' });
});

test('backups carry the details, and older files do not remove them', async ({ page }) => {
  await seed(page, { me }); await page.tap('#t-settings');
  const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]), text = fs.readFileSync(await d.path(), 'utf8');
  const restore = async t => { await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(t) }); await page.tap('#restore'); await expect(page.locator('dialog')).toBeHidden(); };
  await restore(JSON.stringify({ ...JSON.parse(text), me: undefined })); expect(await get(page, 'me')).toEqual(me);
  await page.evaluate(() => localStorage.removeItem('workoutlog.me')); await page.reload(); await restore(text); expect(await get(page, 'me')).toEqual(me);
});

test('workouts finished before the details were added keep their first estimate', async ({ page }) => {
  const t = new Date(2026, 5, 1, 9).getTime();
  await seed(page, { workouts: { w1: { p: 'g', n: 'Gym', at: t, end: t + 36e5 } }, 'day.2026-06-01': { a: { p: 'g', s: 'w1', ex: 'x-leg-press', n: 'Leg press', w: 10, r: 8, u: 'kg', t } } });
  const save = async w => { await page.tap('#t-settings'); await page.tap('#details'); await type(page, '180', w, '1996'); await page.tap('#sex-m'); await page.tap('#saveme'); await page.tap('#t-history'); await expect(page.locator('.day .cal')).toHaveText('About 260 calories'); };
  await save('80'); await save('160');
});
