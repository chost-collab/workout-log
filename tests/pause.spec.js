// Pausing the rest timer.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const X = ['push-up', 'biceps-curl', 'dumbbell-row', 'goblet-squat', 'plank', 'sit-up'].map(i => 'x-' + i);
const seed = async (page, prefs = {}, name = 'Home') => {
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name, items: X, at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10] }, has: [], mid: 1 } } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90, ...prefs } } }); await page.reload();
};
const log = async page => { await page.evaluate(() => { addSet('x-push-up', 10, 0); noMoment(); render(); }); };

const num = page => page.locator('#restleft'), say = page => page.locator('#restsay'), P = '#restpause';

test('pausing stops the countdown, over a reload too, and Resume carries on from there', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(13000); await expect(page.locator(P)).toHaveText("Pause"); await tap(page, P); const at = await num(page).textContent(); expect(at).toMatch(/^1:1\d$/);
  await expect(say(page)).toHaveText('paused'); await expect(page.locator(P)).toHaveText('Resume'); await expect(page.locator('#restless')).toBeHidden(); await expect(page.locator('#restmore')).toBeHidden(); await expect(page.locator('#restskip')).toBeVisible();
  await page.clock.fastForward(20 * 60000); await page.clock.runFor(1500); await expect(num(page)).toHaveText(at); await page.reload(); await expect(num(page)).toHaveText(at); await expect(say(page)).toHaveText('paused');
  await tap(page, P); await expect(say(page)).toHaveText('rest left'); await page.clock.runFor(10000); const s = t => +t.split(':')[0] * 60 + +t.split(':')[1]; const gone = s(at) - s(await num(page).textContent()); expect(gone).toBeGreaterThan(8); expect(gone).toBeLessThan(14);
  // Twice in one rest, and the 15 second buttons still work after it.
  await tap(page, P); await page.clock.fastForward(60000); await tap(page, P); const b = s(await num(page).textContent()); await tap(page, '#restmore'); expect(s(await num(page).textContent()) - b).toBeGreaterThan(11);
  await page.clock.fastForward(120000); await page.clock.runFor(1500); await expect(say(page)).toHaveText('Rest over'); await expect(page.locator(P)).toBeHidden();
});

test('the next set starts a fresh rest, and Skip works while paused', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(20000); await tap(page, P); await page.clock.fastForward(60000); await log(page); await expect(say(page)).toHaveText('rest left'); await expect(page.locator(P)).toHaveText('Pause'); await expect(num(page)).toHaveText(/^1:[23]\d$/);
  await tap(page, P); await tap(page, '#restskip'); await expect(page.locator('#restsay')).toHaveText('Ready'); await page.clock.runFor(2000); await expect(page.locator('#restsay')).toHaveText('Ready');
});

test('changing the rest length keeps it paused, and a rest that counts up pauses too', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(4000); await tap(page, P); await tap(page, "#oc-wkrest"); await tap(page, '#wr-120'); await expect(say(page)).toHaveText('paused'); await expect(num(page)).toHaveText(/^1:5\d$/);
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-0'); await expect(say(page)).toHaveText('paused'); const at = await num(page).textContent(); await page.clock.fastForward(90000); await page.clock.runFor(1500); await expect(num(page)).toHaveText(at);
  await tap(page, P); await expect(say(page)).toHaveText('resting'); await expect(page.locator('#resting')).not.toHaveClass(/over/);
});

test('a shorter rest that is already used up ends the pause, instead of leaving it stuck', async ({ page }) => {
  await seed(page, { rest: 120 }); await tap(page, '#go-h'); await log(page); await page.clock.runFor(95000); await tap(page, P); await expect(say(page)).toHaveText('paused');
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-60'); await expect(say(page)).toHaveText('Rest over'); await expect(page.locator(P)).toBeHidden(); await expect(page.locator('#restskip')).toHaveText('Hide');
  // Back to a longer one: it goes on counting down, not paused.
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-120'); await expect(say(page)).toHaveText('rest left'); await expect(page.locator(P)).toHaveText('Pause');
});
