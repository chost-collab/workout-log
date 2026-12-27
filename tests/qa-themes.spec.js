// QA checks on the colour themes.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => {
  errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./');
  await page.evaluate(() => { const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)); s('collections', { g: { name: 'Gym', items: ['x-bench-press', 'x-leg-press'], at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g', rest: 60 } }); }); await page.reload();
});
test.afterEach(() => expect(errors).toEqual([]));
const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const back = (page, s) => page.locator(s).first().evaluate(e => getComputedStyle(e).backgroundColor);

test('switching while resting keeps the workout and the rest, and only a rest that is over is coloured', async ({ page }) => {
  await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 50); noMoment(); }); const grey = await back(page, '.resting');
  await tap(page, '#t-settings'); await tap(page, '#th-pink'); await tap(page, '#t-home'); await expect(page.locator('.resting')).toContainText('rest left'); expect(await back(page, '.resting')).toBe(grey); expect(await page.evaluate(() => doneNow().length)).toBe(1);
  await page.clock.runFor(62000); await expect(page.locator('.resting.over')).toBeVisible(); expect(await back(page, '.resting')).toBe('rgb(255, 92, 173)');
  await page.evaluate(() => { setPref({ rest: 0 }); addSet('x-bench-press', 10, 50); noMoment(); }); await page.clock.runFor(200000); expect(await back(page, '.resting')).toBe(grey);
});

test('a backup from before themes, or with an unknown one, leaves the colours alone', async ({ page }) => {
  await tap(page, '#t-settings'); await tap(page, '#th-pink');
  const on = await page.evaluate(() => { const mk = t => { const o = JSON.parse(backupText()); if (t) o.prefs.main.theme = t; else delete o.prefs.main.theme; return JSON.stringify(o); }; return [mk(), mk('__proto__'), mk('purple')].map(t => { restore(readBackup(t)); render(); return document.documentElement.dataset.theme; }); });
  expect(on).toEqual(['pink', 'pink', 'purple']);
});

test('in Orange, plates next to each other are still easy to tell apart', async ({ page }) => {
  await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 50); addSet('x-leg-press', 10, 50); noMoment(); go('workout'); }); expect(await back(page, '.bar i.alt')).toBe('rgb(255, 165, 111)');
});
