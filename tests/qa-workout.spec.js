// QA checks of workout sessions: updating mid-day, the four-hour finish, repeated taps, backups and links during a workout.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const places = { h: { name: 'Home', items: ['x-biceps-curl'], kit: null, at: 1 }, g: { name: 'Gym', items: ['x-leg-press', 'x-leg-curl'], kit: null, at: 2 } };
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'h' } }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const log = async page => { await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); };
const finish = async page => { await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter'); await page.waitForSelector('#first'); };
const minutes = async (page, n) => { await page.clock.fastForward(n * 60000 - 2000); await page.clock.runFor(2000); };
const file = b => ({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(typeof b === 'string' ? b : JSON.stringify({ format: 'workout-log-backup', v: 1, ...b })) });
const oldSet = (p, t) => ({ p, ex: 'x-leg-press', n: 'Leg press', w: 10, r: 8, u: 'kg', t });
const heads = page => page.locator('.dh small');

/* ---------- bugs that were fixed ---------- */

test('letters such as g, p and y are not cut off in names', async ({ page }) => {
  await seed(page); await page.evaluate(() => document.fonts.ready);
  // Room below the baseline, against how far the lowest letter reaches.
  const cut = () => page.evaluate(() => [...document.querySelectorAll('.nm')].map(e => {
    const s = getComputedStyle(e), c = document.createElement('canvas').getContext('2d'); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const m = c.measureText('gpy'), line = parseFloat(s.lineHeight), below = (line - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxDescent;
    return m.actualBoundingBoxDescent - below - parseFloat(s.paddingBottom);
  }).filter(over => over > 0.5).length);
  expect(await cut()).toBe(0);
  await toPlace(page, 'g'); await page.tap('#go-g'); expect(await cut()).toBe(0);
});

test('a set being typed when the workout finishes by itself is not silently dropped', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page);
  await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#ot'); await page.fill('#vw', '55');
  await minutes(page, 241);
  // Either the sheet has closed, or its button must still log the set or say why not.
  if (!await page.locator('#logother').isVisible()) return;
  await page.tap('#logother');
  const kept = Object.values(await get(page, 'day.2026-06-03')).some(s => s.w === 55);
  expect(kept || await page.locator('#toast').isVisible()).toBe(true);
});

test('restoring a backup made halfway does not shorten a workout finished since', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await minutes(page, 10); await log(page);
  await page.tap('#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]);
  const half = fs.readFileSync(await d.path(), 'utf8');
  await page.tap('#t-home'); await minutes(page, 40); await log(page); await finish(page);
  await page.tap('#t-history'); await expect(heads(page)).toContainText('3 sets, 50 min');
  await page.setInputFiles('#file', file(half)); await page.tap('#restore');
  await expect(page.locator('dialog')).toBeHidden(); await expect(heads(page)).toContainText('3 sets, 50 min', { timeout: 1000 });
});

test('quick repeated taps on Finish workout stay on the page that follows', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await page.tap('#finish');
  const b = await page.locator('#done').boundingBox();
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.clock.runFor(300); await expect(page.locator('.earn')).toBeVisible({ timeout: 1000 });
});

/* ---------- working today, and must stay that way ---------- */

test('updating on a day that already has sets keeps them as their own workout', async ({ page }) => {
  const t = new Date(2026, 5, 3, 9).getTime();
  await seed(page, { 'day.2026-06-03': { a: oldSet('g', t), b: oldSet('g', t + 6e5) } });
  await toPlace(page, 'g');
  await toPlace(page, 'g'); await page.tap('#go-g'); await expect(page.locator('#today')).toContainText('No sets yet'); await log(page); await finish(page);
  await page.tap('#t-history'); await expect(heads(page)).toHaveText(['Gym, 1 set ›', 'Gym, 2 sets ›']);
});

test('the four-hour finish works from the Finish page', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await page.tap('#finish'); await minutes(page, 241);
  await expect(page.locator('#saved')).toContainText('Gym workout saved, 1 set');
  await expect.poll(() => page.evaluate(() => [location.hash, history.state?.d || 0])).toEqual(['', 0]);
});

test('exercises being changed when the workout finishes by itself can still be saved', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await page.tap('#change'); await page.tap('#a-x-lat-pulldown'); await minutes(page, 241);
  await page.tap('#saveplace'); await expect.poll(async () => (await get(page, 'collections')).g.items).toEqual(['x-leg-press', 'x-leg-curl', 'x-lat-pulldown']);
});

test('restoring an old file, or opening a link, leaves the workout going', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page);
  await page.setInputFiles('#file', file({ collections: { z: { name: 'gym', items: ['x-lat-pulldown'], at: 9 } }, prefs: { main: { place: 'z' } }, days: { '2026-01-02': { q: oldSet('z', new Date(2026, 0, 2).getTime()) } } }));
  await page.tap('#restore'); await expect(page.locator('.box')).toHaveCount(3); await expect(page.locator('#today')).toContainText('1 set');
  await page.tap('#toast button'); await expect(page.locator('.box')).toHaveCount(2); await expect(page.locator('#today')).toContainText('1 set');
  const link = './#add=' + file({ collections: { t: { name: 'Test', items: ['x-lat-pulldown'] } }, workouts: { other: { p: 't', at: 5, end: 0 } } }).buffer.toString('base64url');
  await page.goto('about:blank'); await page.goto(link); await page.tap('#addplace');
  await expect(page.locator('h1')).toHaveText('Gym'); expect(Object.keys(await get(page, 'workouts'))).toHaveLength(1);
});

test('renaming or deleting a place keeps its workouts in History', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await log(page); await finish(page);
  await toPlace(page, 'g'); await page.tap('#ed-g'); await page.tap('#rename'); await page.fill('#rname', 'Big gym'); await page.tap('#saverename'); await page.tap('#back'); await page.waitForSelector('#first');
  await page.tap('#t-history'); await expect(heads(page)).toHaveText('Big gym, 1 set ›');
  await page.tap('#t-home'); await toPlace(page, 'g'); await page.tap('#ed-g'); await page.tap('#delplace'); await page.waitForSelector('#first');
  await page.tap('#t-history'); await expect(heads(page)).toContainText('1 set'); await page.tap('.day'); await expect(page.locator('.chips button')).toHaveCount(1);
});

test('a renamed and then deleted place keeps its new name in History', async ({ page }) => {
  await page.goto('./'); await page.tap('#fg'); await page.tap('#a-x-leg-press'); await page.tap('#saveplace'); await page.tap('[data-a=start]');
  await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#op1'); await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter');
  await page.tap('[data-a=editplace]'); await page.tap('#rename'); await page.fill('#rname', 'Old gym'); await page.tap('#saverename'); await page.tap('#delplace');
  await page.tap('#t-history'); await expect(page.locator('.dh')).toContainText('Old gym, 1 set');
});
