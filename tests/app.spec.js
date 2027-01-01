const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); });
test.afterEach(() => expect(errors).toEqual([]));

const choices = page => page.locator('.ask .o').allTextContents();
const saved = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const sets = async page => Object.entries(await saved(page)).filter(([k]) => k.startsWith('workoutlog.day.')).flatMap(([, v]) => Object.values(JSON.parse(v)));
// Starts a workout at a place, or finishes the one going on.
const go = async (page, name) => { await toPlace(page, name); await page.click('[data-a=start]'); };
const finish = async page => { await page.click('#finish'); await page.click('#done'); await page.press('#edone', 'Enter'); await page.waitForSelector('#first'); };
async function gym(page, ...ids) {
  await page.goto('./'); await page.click('#fg');
  for (const id of ids) await page.click('#a-x-' + id);
  await page.click('#saveplace'); await go(page, 'Gym');
}
async function home(page) {
  await page.goto('./'); await page.click('#fh');
  await page.click('#ko-dumbbell'); await page.fill('#kit-dumbbell', '1, 4.5 10 and 15kg'); await page.click('#kb-dumbbell');
  await page.click('#kitnext'); await page.click('#tickall'); await page.click('#saveplace'); await go(page, 'Home');
}
const other = async (page, id, w, r) => { await page.click('#b-x-' + id); await page.tap('#setgo'); await page.click('#ot'); await page.fill('#vw', w); await page.fill('#vr', r); await page.click('#logother'); };

test('logs a set from three rep and three weight choices, and keeps it after a reload', async ({ page }) => {
  await gym(page, 'lat-pulldown', 'leg-press');
  await expect(page.locator('.box')).toHaveCount(2);
  await other(page, 'lat-pulldown', '50', '8');
  await page.click('#b-x-lat-pulldown'); await page.tap('#setgo');
  expect(await choices(page)).toEqual(['6 reps', '8 reps', '10 reps']);
  await page.click('#op2');
  expect(await choices(page)).toEqual(['47.5 kg', '50 kg', '52.5 kg']);
  await expect(page.locator('.same')).toHaveText('50 kg');
  await page.click('#op2');
  await page.reload();
  await expect(page.locator('#b-x-lat-pulldown small')).toHaveText('2 sets, 52.5 kg × 10');
  expect((await sets(page)).map(s => [s.w, s.r])).toEqual([[50, 8], [52.5, 10]]);
});

test('home offers only the dumbbells you own', async ({ page }) => {
  await home(page);
  await page.click('#b-x-hammer-curl'); await page.tap('#setgo'); await page.click('#op1');
  expect(await choices(page)).toEqual(['1 kg', '4.5 kg', '10 kg']);
  await page.click('#op2');
  await page.click('#b-x-hammer-curl'); await page.tap('#setgo'); await page.click('#op1');
  expect(await choices(page)).toEqual(['4.5 kg', '10 kg', '15 kg']);
  await page.click('#ot'); await page.click('#pw');
  await expect(page.locator('#vw')).toHaveValue('15');
  await page.click('#x');
  await expect(page.locator('#b-x-back-squat')).toHaveCount(0);
  await page.click('#bk'); await page.click('#bk');
  await page.click('#b-x-push-up'); await page.tap('#setgo'); await page.click('#op1');
  expect(await choices(page)).toEqual(['No weight', '1 kg', '4.5 kg']);
});

test('each place has its own exercises, sets and last weights', async ({ page }) => {
  await gym(page, 'biceps-curl'); await other(page, 'biceps-curl', '30', '8'); await finish(page);
  await page.click('#newplace'); await page.fill('#cname', 'Hotel'); await page.click('#named'); await page.click('#skipkit'); await page.click('#a-x-biceps-curl'); await page.click('#saveplace'); await go(page, 'Hotel');
  await expect(page.locator('#today')).toContainText('No sets yet');
  await other(page, 'biceps-curl', '12', '8');
  await finish(page); await go(page, 'Gym');
  await page.click('#b-x-biceps-curl'); await page.tap('#setgo'); await page.click('#op1');
  await expect(page.locator('.same')).toHaveText('30 kg');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Gym');
});

test('undo, edit and delete a set', async ({ page }) => {
  await gym(page, 'leg-press'); await other(page, 'leg-press', '100', '10');
  await page.click('#toast button'); expect(await sets(page)).toEqual([]);
  await other(page, 'leg-press', '100', '10');
  await page.click('#today'); await page.click('.chips button'); await page.click('#mr'); await page.click('#saveset');
  expect((await sets(page))[0].r).toBe(9);
  await page.click('#back'); await page.click('#t-history'); await page.click('.day'); await page.click('.chips button'); await page.click('#delset'); expect(await sets(page)).toEqual([]);
  await page.click('#toast button'); expect(await sets(page)).toHaveLength(1);
});

test('own exercises can be added, renamed and given a picture, and names are never treated as code', async ({ page }) => {
  await page.goto('./'); await page.click('#fg');
  await page.fill('#find', '<img src=x onerror=alert(1)>'); await page.click('#mk-Legs'); await page.click('#saveplace'); await go(page, 'Gym');
  await expect(page.locator('.box .nm')).toHaveText('<img src=x onerror=alert(1)>');
  await page.click('.how'); await page.click('#edx');
  await page.fill('#ename', 'Sled'); await page.click('#pc-calf-raise'); await page.click('#saveex');
  await expect(page.locator('h1')).toHaveText('Sled'); await page.click('#back'); await expect(page.locator('.box .nm')).toHaveText('Sled');
});

test('backup and restore bring everything back, and undo reverses a restore', async ({ page }) => {
  await home(page); await other(page, 'hammer-curl', '10', '8');
  await page.click('#t-settings');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#backup')]);
  const path = await file.path(), before = await sets(page);
  await expect(page.locator('.set', { hasText: 'Backup' }).first()).toContainText('Last backup');
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('workoutlog.')) localStorage.removeItem(k); });
  await page.goto('./'); await page.reload(); await expect(page.locator('#fg')).toBeVisible();
  await expect(page.locator('#choose')).toBeVisible();
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(path) });
  await expect(page.locator('dialog')).toContainText('1 set over 1 day and 1 place');
  await page.click('#restore'); expect(await sets(page)).toEqual(before);
  await page.click('#t-home'); await go(page, 'Home'); await expect(page.locator('#b-x-hammer-curl small')).toHaveText('Last 10 kg × 8');
  await page.reload(); await expect(page.locator('#b-x-hammer-curl small')).toHaveText('Last 10 kg × 8');
  await page.click('#t-settings');
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'workout-log-backup', v: 1, days: { '2025-01-02': { a: { ex: 'x-squat', n: '<b>', w: 'x', r: 5, t: 1 } }, bad: { b: {} } }, exercises: { q: { name: 'Q', pic: 'constructor' } } })) });
  await page.click('#restore'); expect(await sets(page)).toHaveLength(2);
  await page.click('#toast button'); expect(await sets(page)).toEqual(before);
  await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(page.locator('#toast')).toContainText('isn’t a Workout log backup');
});

test('says so when a set cannot be saved', async ({ page }) => {
  await gym(page, 'leg-press');
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await other(page, 'leg-press', '100', '10');
  await expect(page.locator('.note')).toContainText('could not be saved');
});

test('restoring after setting a place up again joins the two, and shows the backup date', async ({ page }) => {
  await gym(page, 'leg-press'); await other(page, 'leg-press', '80', '8');
  await finish(page); await page.click('#t-settings');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#backup')]);
  const buffer = fs.readFileSync(await file.path());
  await page.evaluate(() => Object.keys(localStorage).forEach(k => localStorage.removeItem(k)));
  await page.goto('./'); await page.reload(); await gym(page, 'leg-curl'); await page.click('#finish');
  await page.click('#t-settings'); await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer }); await page.click('#restore');
  await expect(page.locator('.set', { hasText: 'Backup' }).first()).toContainText('Last backup');
  await page.click('#t-home');
  await expect(page.locator('.places [aria-pressed]')).toHaveCount(1); await go(page, 'Gym');
  await expect(page.locator('#b-x-leg-press small')).toHaveText('Last 80 kg × 8');
  await expect(page.locator('#b-x-leg-curl')).toBeVisible();
});

test('reads weights the way people type them, and keeps each in its own unit', async ({ page }) => {
  await page.goto('./'); await page.click('#fh');
  const kit = async () => { await page.click('#t-home'); await page.click('[data-a=editplace]'); await page.click('#e-kit'); await page.waitForSelector('#kitnext'); };
  const own = () => page.locator('[data-a=unown]').allTextContents(), type = async t => { await page.click('#ko-dumbbell'); await page.fill('#kit-dumbbell', t); await page.click('#kb-dumbbell'); };
  await type('2x10kg 4,5'); expect(await own()).toEqual(['4.5 kg', '10 kg']);
  await type('1,15,20'); expect(await own()).toEqual(['1 kg', '4.5 kg', '10 kg', '15 kg', '20 kg']);
  await page.click('#kitnext'); await page.click('#tickall'); await page.click('#saveplace');
  await page.click('#t-settings'); await page.click('#u-lb'); await kit();
  await type('25'); await page.click('#kitnext'); await page.waitForSelector('#e-kit'); await page.reload(); await page.click('#e-kit');
  expect(await own()).toContain('25 lb'); expect(await own()).toHaveLength(6);
  await page.click('#back'); await page.click('#rename'); await page.click('#x'); await page.click('#back'); await page.click('#t-settings'); await page.click('#u-kg'); await kit();
  expect(await own()).toEqual(['1 kg', '4.5 kg', '10 kg', '11.5 kg', '15 kg', '20 kg']);
});

test('changing only the reps leaves the weight exactly as it was', async ({ page }) => {
  await gym(page, 'leg-press'); await other(page, 'leg-press', '101.25', '8');
  await page.click('#t-settings'); await page.click('#u-lb'); await page.click('#t-history');
  await page.click('.day'); await page.click('.chips button'); await page.click('#mr'); await page.click('#saveset');
  expect((await sets(page)).map(s => [s.w, s.u, s.r])).toEqual([[101.25, 'kg', 7]]);
});

test('asks before leaving out a typed name that is close to others', async ({ page }) => {
  await page.goto('./'); await page.click('#fg'); await page.fill('#find', 'cable row'); await page.click('#saveplace');
  await expect(page.locator('#make')).toContainText('add “cable row”');
  await page.click('#mk-Back'); await page.click('#saveplace'); await go(page, 'Gym');
  await expect(page.locator('.box .nm')).toHaveText('cable row');
  await page.click('#change'); await page.fill('#find', 'press'); await page.click('#a-x-leg-press'); await page.click('#saveplace');
  await expect(page.locator('.box')).toHaveCount(2);
});

test('a backup still loads if the screen redraws while the file picker is open', async ({ page }) => {
  await gym(page, 'leg-press'); await page.click('#t-settings');
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.click('#choose')]);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await picker.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from('{"format":"workout-log-backup","v":1}') });
  await expect(page.locator('dialog')).toContainText('Restore this backup?');
});

const ready = page => page.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise(r => setTimeout(r, 50)); });

test('works offline once opened, with its fonts', async ({ page, context }) => {
  await gym(page, 'leg-press'); await ready(page);
  await context.setOffline(true); await page.reload();
  await expect(page.locator('#b-x-leg-press')).toBeVisible();
  await other(page, 'leg-press', '80', '10'); await page.reload();
  await expect(page.locator('#b-x-leg-press small')).toHaveText('1 set, 80 kg × 10');
  expect(await page.evaluate(async () => (await document.fonts.load('700 20px "Barlow Condensed"')).length)).toBe(1);
  await context.setOffline(false);
});

test('leaves the other app on this address alone, and repairs its own cache', async ({ page, context }) => {
  await page.goto('/other/');
  await page.evaluate(async () => { localStorage.setItem('other', '1'); await (await caches.open('other-v1')).put('/other/x', new Response('hi')); });
  await gym(page, 'leg-press'); await ready(page);
  const keys = Object.keys(await saved(page)).filter(k => k !== 'other');
  expect(keys.length).toBeGreaterThan(0); expect(keys.every(k => k.startsWith('workoutlog.'))).toBe(true);
  expect(await page.evaluate(async () => [localStorage.getItem('other'), (await caches.keys()).includes('other-v1')])).toEqual(['1', true]);
  await page.evaluate(async () => { for (const k of await caches.keys()) if (k !== 'other-v1') await caches.delete(k); });
  await page.reload();
  await expect.poll(() => page.evaluate(async () => { const k = (await caches.keys()).find(x => x.startsWith('workoutlog-cache-')); return k ? (await (await caches.open(k)).keys()).length : 0; })).toBe(23);
  await context.setOffline(true); await page.reload(); await expect(page.locator('#b-x-leg-press')).toBeVisible(); await context.setOffline(false);
});

test('a new release shows the update banner and keeps saved data', async ({ page, context }) => {
  await gym(page, 'leg-press'); await other(page, 'leg-press', '80', '10'); await ready(page);
  const before = await saved(page);
  await context.addCookies([{ name: 'release', value: '2', url: 'http://localhost:8321' }]);
  await expect(page.locator('#update')).toBeHidden();
  await page.reload(); await expect(page.locator('#update')).toBeVisible();
  expect(await page.evaluate(() => window.release)).toBeUndefined();
  await page.click('#update');
  await expect.poll(() => page.evaluate(() => window.release).catch(() => 0)).toBe(2);
  expect(await saved(page)).toEqual(before);
  await expect(page.locator('#update')).toBeHidden();
  expect(await page.evaluate(async () => (await caches.keys()))).toEqual(['workoutlog-cache-release2']);
});

test('is installable from its own folder', async ({ page, request }) => {
  await page.goto('./');
  const m = await (await request.get('manifest.webmanifest')).json();
  expect(m.id).toBe('/workout-log/'); expect([m.start_url, m.scope, m.display]).toEqual(['./', './', 'standalone']);
  for (const i of m.icons) expect((await request.get(i.src)).ok()).toBe(true);
  expect(m.icons.some(i => i.purpose === 'maskable')).toBe(true);
});

for (const width of [320, 412, 480]) test(`nothing runs off the side at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 860 }); await home(page);
  for (const tab of ['home', 'history', 'settings']) {
    await page.click('#t-' + tab);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  for (const p of ['workout', 'place', 'place/items', 'place/kit', 'new', 'ex/x-incline-dumbbell-press']) {
    await page.evaluate(p => { location.hash = p; }, p); await page.waitForSelector('#back');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('stays quick with three years of workouts', async ({ page }) => {
  await gym(page, 'lat-pulldown', 'leg-press', 'leg-curl', 'cable-fly', 'face-pull');
  await page.evaluate(() => { for (let d = 1; d < 600; d++) { const o = {}, t = Date.now() - d * 1.8 * 864e5, x = new Date(t); for (let i = 0; i < 25; i++) o['s' + i] = { p: 'g', ex: 'x-leg-press', n: 'Leg press', w: 80, r: 10, u: 'kg', t: t + i }; localStorage.setItem('workoutlog.day.' + x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'), JSON.stringify(o)); } });
  await page.reload();
  await page.click('#b-x-leg-press'); await page.tap('#setgo'); await page.click('#op1');
  const ms = await page.evaluate(() => { const t = performance.now(); document.querySelector('#op1').click(); return performance.now() - t; });
  expect(ms).toBeLessThan(400);
});
