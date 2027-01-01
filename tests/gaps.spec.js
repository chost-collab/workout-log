// The weights each machine has at each place.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const old = new Date(2026, 5, 1, 9).getTime(), set = (p, ex, w, r, t = 0) => ({ p, ex, n: ex, w, r, u: 'kg', t: old + t });
const places = { g: { name: 'Gym', items: ['x-lat-pulldown', 'x-leg-press', 'x-seated-cable-row', 'x-push-up', 'x-assisted-pull-up'], kit: null, at: 1 }, o: { name: 'Other gym', items: ['x-lat-pulldown'], kit: null, at: 2 }, h: { name: 'Home', items: ['x-biceps-curl'], kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [] }, at: 3, seen: 99 } };
const seed = async (page, more = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'g' } }, 'day.2026-06-01': { a: set('g', 'x-lat-pulldown', 50, 8) }, ...more }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const weigh = async (page, id) => { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#op1'); };
const choices = page => page.locator('.o').allTextContents();

test('a machine’s gap, lightest weight and changes set the choices, only at that place', async ({ page }) => {
  await seed(page); await toPlace(page, 'g'); await page.tap('#go-g'); await weigh(page, 'lat-pulldown'); expect(await choices(page)).toEqual(['47.5 kg', '50 kg', '52.5 kg']);
  await page.tap('#gp'); await expect(page.locator('dialog')).toContainText('For Gym only'); await expect(page.locator('#gc-2\\.5')).toHaveAttribute('aria-pressed', 'true');
  await page.tap('#gc-5'); await expect(page.locator('#gx-min')).toHaveValue('5'); await expect(page.locator('#gprev')).toContainText('45 kg 50 kg 55 kg');
  await page.fill('#gx-gap', '7'); await expect(page.locator('#gx-min')).toHaveValue('1'); await expect(page.locator('#gprev')).toContainText('43 kg 50 kg 57 kg');
  await page.fill('#gx-min', '7'); await expect(page.locator('#gapoff')).toContainText('Your last set was 50 kg, which isn’t on this list');
  await page.tap('#gc-5'); await page.fill('#gx-min', '5'); await expect(page.locator('#gapoff')).toHaveCount(0);
  await page.tap('#addband'); await expect(page.locator('#gprev')).toContainText('Fill in both boxes'); await page.tap('#savegaps'); await expect(page.locator('dialog')).toBeVisible();
  await page.fill('#gx-from-0', '50'); await page.fill('#gx-every-0', '10'); await expect(page.locator('#gprev')).toContainText('45 kg 50 kg 60 kg'); await expect(page.locator('#gprev')).toContainText('All of them: 5, 10, 15 … 40, 45, 50, 60, 70');
  await page.tap('#savegaps'); await expect(page.locator('dialog')).toBeHidden(); expect(await choices(page)).toEqual(['45 kg', '50 kg', '60 kg']); await expect(page.locator('.same')).toHaveText('50 kg');
  await page.tap('#ot'); await page.tap('#pw'); await expect(page.locator('#vw')).toHaveValue('60'); await page.tap('#pw'); await expect(page.locator('#vw')).toHaveValue('70');
  await page.tap('#gapsheet'); await page.tap('#x'); await expect(page.locator('#vw')).toHaveValue('70'); await page.tap('#logother');
  await page.tap('#h-x-lat-pulldown'); await expect(page.locator('#gapex')).toContainText('Weights at GymEvery 5 kg, from 5 kg, then every 10 kg from 50 kg'); await page.tap('#back');
  // Changing the place's exercises keeps it, and the other gym has its own.
  await page.tap('#change'); await page.tap('#a-x-leg-press'); await page.tap('#saveplace'); expect((await get(page, 'collections')).g.gaps['x-lat-pulldown']).toEqual({ min: 5, gap: 5, bands: [{ from: 50, gap: 10 }], u: 'kg' });
  await page.tap('#finish'); await page.tap('#done'); await page.press('#edone', 'Enter'); await toPlace(page, 'o'); await page.tap('#go-o'); await weigh(page, 'lat-pulldown'); expect(await choices(page)).toEqual(['67.5 kg', '70 kg', '72.5 kg']);
  expect(Object.values(await get(page, 'day.2026-06-01'))[0].w).toBe(50);
});

test('gaps are not offered for owned weights or body weight, and an old gap still counts', async ({ page }) => {
  await seed(page, { exercises: { 'x-leg-press': { name: 'Leg press', body: 0, kit: '', inc: 10 } } });
  await toPlace(page, 'g'); await page.tap('#go-g'); await weigh(page, 'leg-press'); expect(await choices(page)).toEqual(['10 kg', '20 kg', '30 kg']); await page.tap('#gp'); await expect(page.locator('#gx-gap')).toHaveValue('10'); await page.tap('#x');
  await page.tap('#bk'); await page.tap('#bk'); await weigh(page, 'push-up'); await expect(page.locator('#gp')).toHaveCount(0); await page.tap('#ot'); await expect(page.locator('#gapsheet')).toHaveCount(0); await page.tap('#x');
  await page.tap('#bk'); await page.tap('#bk'); await page.tap('#finish'); await toPlace(page, 'h'); await page.tap('#go-h'); await page.tap('#h-x-biceps-curl'); await expect(page.locator('#gapex')).toHaveCount(0); await expect(page.locator('#gapsheet')).toHaveCount(0);
});

test('plan suggestions follow the machine, also when it is set midway', async ({ page }) => {
  await seed(page, { 'day.2026-06-01': { a: set('g', 'x-lat-pulldown', 50, 12), b: set('g', 'x-lat-pulldown', 50, 12, 1), c: set('g', 'x-assisted-pull-up', 30, 12), d: set('g', 'x-assisted-pull-up', 30, 12, 1) }, collections: { ...places, g: { ...places.g, gaps: { 'x-assisted-pull-up': { min: 6, gap: 6, bands: [], u: 'kg' } } } } });
  await toPlace(page, 'g'); await page.tap('#pl-g'); await page.waitForTimeout(900); await page.tap('#ar-Back'); await page.tap('#makeplan'); await page.waitForTimeout(900); await expect(page.locator('#p-x-lat-pulldown')).toContainText('52.5 kg');
  expect(await page.evaluate(() => planItem('x-assisted-pull-up', 3).w)).toBe(30); // 24 is a big jump from 30, so more reps first
  await page.tap('#startplan'); await page.waitForTimeout(900); await page.tap('.rec'); await page.waitForTimeout(900); await weigh(page, 'lat-pulldown'); await page.tap('#gp'); await page.tap('#gc-10'); await page.tap('#savegaps');
  expect(await choices(page)).toEqual(['40 kg', '50 kg', '60 kg']); await page.tap('#bk'); await page.tap('#bk'); await expect(page.locator('#b-x-lat-pulldown')).toContainText('Try 50 kg');
});

test('gaps convert between kg and lb', async ({ page }) => {
  await seed(page, { collections: { ...places, g: { ...places.g, gaps: { 'x-lat-pulldown': { min: 5, gap: 5, bands: [], u: 'kg' } } } }, prefs: { main: { unit: 'lb', place: 'g' } } });
  await toPlace(page, 'g'); await page.tap('#go-g'); await weigh(page, 'lat-pulldown'); expect(await choices(page)).toEqual(['99 lb', '110 lb', '121.5 lb']);
  await page.tap('#gp'); await expect(page.locator('#gx-gap')).toHaveValue('11'); await page.tap('#gc-10'); await page.fill('#gx-min', '10'); await page.tap('#savegaps'); expect(await choices(page)).toEqual(['100 lb', '110 lb', '120 lb']);
});

test('gaps travel in backups and place links, and bad ones are left out', async ({ page }, info) => {
  const gap = { min: 5, gap: 5, bands: [{ from: 60, gap: 10 }], u: 'kg' }, good = { ...places.g, gaps: { 'x-lat-pulldown': gap } };
  await seed(page, { collections: { g: good } }); await page.tap('#t-settings'); const [dl] = await Promise.all([page.waitForEvent('download'), page.tap('[data-a=backup]')]);
  const file = info.outputPath('b.json'); await dl.saveAs(file); const o = JSON.parse(fs.readFileSync(file)); expect(o.collections.g.gaps).toEqual({ 'x-lat-pulldown': gap });
  Object.assign(o.collections.g.gaps, { 'x-leg-press': { min: 5, gap: 0 }, 'x-seated-cable-row': { min: 5, gap: 5, bands: [{ from: 2, gap: 5 }] }, constructor: gap, 'x-push-up': 'no' }); fs.writeFileSync(file, JSON.stringify(o));
  const mine = { min: 2, gap: 4, bands: [], u: 'kg' }; await page.evaluate(([g, m]) => localStorage.setItem('workoutlog.collections', JSON.stringify({ g: { ...g, gaps: { 'x-leg-press': m } } })), [places.g, mine]); await page.reload();
  await page.setInputFiles('#file', file); await page.tap('#restore'); expect((await get(page, 'collections')).g.gaps).toEqual({ 'x-leg-press': mine, 'x-lat-pulldown': gap });
  // An older backup without them keeps the phone's.
  delete o.collections.g.gaps; const older = info.outputPath('older.json'); fs.writeFileSync(older, JSON.stringify(o)); await page.setInputFiles('#file', older); await page.tap('#restore'); expect(Object.keys((await get(page, 'collections')).g.gaps)).toHaveLength(2);
  const link = Buffer.from(JSON.stringify({ format: o.format, v: 1, collections: { z: { ...good, name: 'New gym', items: ['x-lat-pulldown'], gaps: { 'x-lat-pulldown': gap, 'x-leg-press': gap } } } })).toString('base64url');
  await page.goto('./#add=' + link); await page.reload(); await page.goto('about:blank'); await page.goto('./#add=' + link); await page.tap('#addplace'); expect(Object.values(await get(page, 'collections')).find(c => c.name === 'New gym').gaps).toEqual({ 'x-lat-pulldown': gap });
});

test('the list of weights comes out right', async ({ page }) => {
  expect(await page.evaluate(() => { const s = (m, top) => stackOf({ u: 'kg', ...m }).filter(w => w <= top); return [s({ min: 7, gap: 7 }, 30), s({ min: 5, gap: 2.5, bands: [{ from: 15, gap: 5 }] }, 30), s({ min: 5, gap: 10, bands: [{ from: 20, gap: 5 }] }, 35), s({ min: 2, gap: 2, bands: [{ from: 20, gap: 10 }, { from: 8, gap: 4 }] }, 45), s({ min: 1.1, gap: 1.1 }, 7), [startOf(5, 47.5), startOf(7, 50), startOf(2.5, 0), startOf(0.1, 0.3)]]; }))
    .toEqual([[7, 14, 21, 28], [5, 7.5, 10, 12.5, 15, 20, 25, 30], [5, 15, 20, 25, 30, 35], [2, 4, 6, 8, 12, 16, 20, 30, 40], [1.1, 2.2, 3.3, 4.4, 5.5, 6.6], [2.5, 1, 2.5, 0.1]]);
});
