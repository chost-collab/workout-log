// QA checks: everyday use, awkward input, and bugs found by hand.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const choices = page => page.locator('.ask .o').allTextContents();
const chips = page => page.locator('.chips button');
const data = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).sort()));
const upload = (page, text) => page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
const ready = page => page.evaluate(async () => { await navigator.serviceWorker.ready; while (!navigator.serviceWorker.controller) await new Promise(r => setTimeout(r, 50)); });
// Starts a workout at a place, or finishes the one going on.
const go = async (page, name) => { await toPlace(page, name); await page.tap('[data-a=start]'); };
const finish = async page => { await page.tap('#finish'); if (await page.locator('#first').count()) return; await page.tap('#done'); await page.press('#edone', 'Enter'); await page.waitForSelector('#first'); };
async function gym(page, ...ids) { await page.tap('#fg'); for (const id of ids) await page.tap('#a-x-' + id); await page.tap('#saveplace'); await go(page, 'Gym'); }
async function log(page, id, w, r) { await page.tap('#b-x-' + id); await page.tap('#setgo'); await page.tap('#ot'); await page.fill('#vw', w); await page.fill('#vr', r); await page.tap('#logother'); }
// Sets shown on the Today page. Leaves that page open.
const todays = async (page, texts) => { await page.tap('#today'); await expect(chips(page)).toHaveText(texts); };
const openDay = async page => { await page.tap('#t-history'); await page.tap('.day'); };
const kitPage = async page => { await page.tap('#t-home'); await page.tap('[data-a=editplace]'); await page.tap('#e-kit'); await page.waitForSelector('#kitnext'); };
const toLog = async page => { await page.waitForSelector('#rename'); await page.tap('#back'); await page.waitForSelector('#first'); };
async function own4(page, w) { await page.tap('#ko-dumbbell'); await page.fill('#kit-dumbbell', w); await page.tap('#kb-dumbbell'); }
async function addPlace(page, name, id) { await page.tap('#newplace'); await page.fill('#cname', name); await page.tap('#named'); await page.tap('#skipkit'); await page.tap('#a-x-' + id); await page.tap('#saveplace'); }
async function saveBackup(page) { await page.tap('#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]); return fs.readFileSync(await d.path(), 'utf8'); }

/* ---------- bugs that were fixed ---------- */

test('tapping the Log tab while choosing a weight does not lose the set', async ({ page }) => {
  await gym(page, 'leg-press');
  await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#op1'); await page.tap('#t-home');
  // Either the box closes, or the weights still on screen must work.
  if (await page.locator('.ask').count()) { await page.tap('#op1'); await expect(page.locator('#today')).toContainText('1 set'); }
  expect(errors).toEqual([]);
});

test('a light last weight is one of the three choices', async ({ page }) => {
  await gym(page, 'lateral-raise'); await log(page, 'lateral-raise', '2', '10');
  await page.tap('#b-x-lateral-raise'); await page.tap('#setgo'); await page.tap('#op1');
  expect(await choices(page)).toContain('2 kg');
});

test('a last set of 2 reps is one of the three choices', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '200', '2');
  await page.tap('#b-x-leg-press'); await page.tap('#setgo');
  expect(await choices(page)).toContain('2 reps');
});

test('editing a gym set while Home is selected steps by gym weights', async ({ page }) => {
  await gym(page, 'biceps-curl'); await log(page, 'biceps-curl', '30', '8'); await finish(page);
  await page.tap('#newplace'); await page.fill('#cname', 'Home'); await page.tap('#named');
  await own4(page, '1 4.5 10 15'); await page.tap('#kitnext');
  await page.tap('#a-x-biceps-curl'); await page.tap('#saveplace');
  await openDay(page); await page.tap('.chips button'); await page.tap('#pw');
  expect(await page.inputValue('#vw')).toBe('32.5');
});

test('every place has a card when there are several', async ({ page }) => {
  await gym(page, 'leg-press'); await finish(page);
  for (const n of ['Home', 'Hotel', 'Work gym', 'Parents']) await addPlace(page, n, 'leg-press');
  await expect(page.locator('.places [aria-pressed]')).toHaveText(['Gym', 'Home', 'Hotel', 'Work gym', 'Parents']);
  await go(page, 'Parents'); await expect(page.locator('h1')).toHaveText('Parents');
});

test('a new exercise typed but not created is not silently dropped on save', async ({ page }) => {
  await page.tap('#fg'); await page.tap('#a-x-leg-press');
  await page.fill('#find', 'Rope climb'); await page.tap('#saveplace');
  // Saving may add it, or keep the sheet open so it can be created.
  const kept = await page.locator('#make.warn').count() || await page.locator('.box', { hasText: 'Rope climb' }).count();
  expect(kept).toBeGreaterThan(0);
});

test('looking at lb and back leaves the owned weights as typed', async ({ page }) => {
  await page.tap('#fh'); await own4(page, '1.25 4.5'); await page.tap('#kitnext'); await page.tap('#tickall'); await page.tap('#saveplace');
  await page.tap('#t-settings'); await page.tap('#u-lb');
  await kitPage(page); await page.tap('#kitnext'); await toLog(page);
  await page.tap('#t-settings'); await page.tap('#u-kg'); await kitPage(page);
  expect(await page.locator('[data-a=unown]').allTextContents()).toEqual(['1.25 kg', '4.5 kg']);
});

test('a workout carries on past midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 1, 23, 58) }); await page.reload();
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '8');
  await page.clock.runFor(5 * 60000);
  expect(await page.textContent('#today')).toContain('1 set');
});

/* ---------- working today, and must stay that way ---------- */

test('three quick taps in one spot only start the set', async ({ page }) => {
  await gym(page, 'leg-press');
  const b = await page.locator('#b-x-leg-press').boundingBox();
  for (let i = 0; i < 3; i++) await page.touchscreen.tap(b.x + b.width / 2, b.y + 130);
  await page.waitForTimeout(700); await expect(page.locator('#setgo')).toHaveText('Done'); await expect(page.locator('.ask')).toHaveCount(0); await expect(page.locator('#today')).toContainText('No sets yet');
});

test('refuses a set with no reps', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '0');
  await expect(page.locator('dialog')).toBeVisible();
  await page.tap('#x'); await expect(page.locator('#today')).toContainText('No sets yet');
});

test('takes a comma as a decimal point in a set', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '82,5', '8');
  await todays(page, ['82.5 kg × 8']);
});

test('deleting a place keeps its sets, and undo brings the place back', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '8');
  await finish(page);
  await page.tap('[data-a=editplace]'); await page.tap('#delplace'); await page.tap('#toast button');
 
  await page.tap('[data-a=editplace]'); await page.tap('#delplace');
  await openDay(page); await expect(chips(page)).toHaveText(['80 kg × 8']);
});

test('switching units does not change saved sets', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '101.25', '8');
  await page.tap('#t-settings'); await page.tap('#u-lb'); await page.tap('#t-history'); await expect(page.locator('.dr')).toContainText('223 lb × 8');
  await page.tap('#t-settings'); await page.tap('#u-kg'); await openDay(page); await expect(chips(page)).toHaveText(['101.25 kg × 8']);
});

test('broken backup files change nothing', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '8'); await page.tap('#t-settings');
  const before = await data(page);
  for (const text of ['', '{"format":"workout-log-backup","v":1,"days":{', '{"format":"workout-log-backup","v":2}', '[]']) {
    await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await upload(page, text);
    await expect(page.locator('#toast')).toContainText('isn’t a Workout log backup');
    await expect(page.locator('dialog')).toBeHidden();
    expect(await data(page)).toEqual(before);
  }
});

test('restoring keeps sets logged after the backup', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '8');
  const file = await saveBackup(page);
  await page.tap('#t-home'); await log(page, 'leg-press', '90', '5');
  await page.tap('#t-settings'); await upload(page, file); await page.tap('#restore');
  await openDay(page); await expect(chips(page)).toHaveText(['80 kg × 8', '90 kg × 5']);
});

test('logs and backs up with no signal', async ({ page, context }) => {
  await gym(page, 'leg-press'); await ready(page); await context.setOffline(true);
  await log(page, 'leg-press', '80', '8'); await page.reload();
  const b = JSON.parse(await saveBackup(page));
  expect(Object.values(b.days).flatMap(d => Object.values(d)).map(s => [s.w, s.r])).toEqual([[80, 8]]);
  await context.setOffline(false);
});

test('an update that finished downloading can be applied with no signal, midway through a set', async ({ page, context }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '8'); await ready(page);
  const before = await data(page);
  await context.addCookies([{ name: 'release', value: '2', url: 'http://localhost:8321' }]);
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await expect(page.locator('#update')).toBeVisible();
  await context.setOffline(true); await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#update');
  await expect.poll(() => page.evaluate(() => window.release).catch(() => 0)).toBe(2);
  expect(await data(page)).toEqual(before);
  await context.setOffline(false);
});

/* ---------- upgrades, restores and equipment ---------- */

const own = page => page.locator('[data-a=unown]');
async function wipe(page) { await page.evaluate(() => Object.keys(localStorage).forEach(k => localStorage.removeItem(k))); await page.goto('./'); await page.reload(); }

// What the first release (85220a8a05) saved. Phones may still hold this, so it must always load.
test('data saved by the first release still works and is kept as it was', async ({ page }) => {
  const kit = { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: ['bench'] };
  await page.evaluate(kit => {
    const put = (k, o) => localStorage.setItem('workoutlog.' + k, JSON.stringify(o));
    put('exercises', { 'x-hammer-curl': { name: 'Hammer curl', body: 0, kit: '', inc: 2.5 } });
    put('collections', { h: { name: 'Home', items: ['x-hammer-curl'], kit, at: 1 } });
    put('prefs', { main: { unit: 'kg', place: 'h' } });
    put('day.2026-01-02', { a: { p: 'h', ex: 'x-hammer-curl', n: 'Hammer curl', w: 10, r: 8, u: 'kg', t: new Date(2026, 0, 2, 12).getTime() } });
  }, kit);
  await page.reload(); await go(page, 'Home');
  await page.tap('#b-x-hammer-curl'); await page.tap('#setgo'); await page.tap('#op1');
  expect(await choices(page)).toEqual(['4.5 kg', '10 kg', '15 kg']);
  await page.tap('#bk'); await page.tap('#bk'); await finish(page); await kitPage(page);
  await expect(own(page)).toHaveText(['1 kg', '4.5 kg', '10 kg', '15 kg']);
  await page.tap('#kitnext'); await page.waitForSelector('#rename');
  expect(JSON.parse((await data(page))['workoutlog.collections']).h.kit).toMatchObject(kit);
});

test('undoing a restore that joined two places puts the phone back as it was', async ({ page }) => {
  await gym(page, 'leg-press'); await log(page, 'leg-press', '80', '8');
  const file = await saveBackup(page);
  await wipe(page); await gym(page, 'leg-curl'); await finish(page);
  const before = (await data(page))['workoutlog.collections'];
  await page.tap('#t-settings'); await upload(page, file); await page.tap('#restore'); await page.tap('#toast button');
  expect((await data(page))['workoutlog.collections']).toBe(before);
  await page.tap('#t-history'); await expect(page.locator('.day')).toHaveCount(0);
});

test('cancelling an edit leaves the equipment list alone', async ({ page }) => {
  await page.tap('#fh'); await own4(page, '1 4.5 10 15'); await page.tap('#kitnext'); await page.tap('#tickall'); await page.tap('#saveplace');
  const before = await data(page);
  await kitPage(page); await own4(page, '20'); await page.tap('#back'); await page.waitForSelector('#rename');
  expect(await data(page)).toEqual(before);
});

test('restoring a place that had no equipment list keeps the one on the phone', async ({ page }) => {
  await gym(page, 'biceps-curl');
  const file = await saveBackup(page);
  await wipe(page);
  await gym(page, 'biceps-curl'); await finish(page); await kitPage(page); await own4(page, '5 10'); await page.tap('#kitnext'); await toLog(page);
  await page.tap('#t-settings'); await upload(page, file); await page.tap('#restore');
  await kitPage(page);
  await expect(own(page)).toHaveText(['5 kg', '10 kg']);
});

test('a weight that cannot be read stays in the box', async ({ page }) => {
  await page.tap('#fh'); await own4(page, 'ten');
  expect(await page.inputValue('#kit-dumbbell')).toBe('ten');
});
