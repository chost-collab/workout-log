// QA: the rest picked during a workout stays with it, and Count up never turns orange.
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
const left = page => page.evaluate(() => Math.ceil(resting().left));
const log = async page => { await page.evaluate(() => { addSet('x-push-up', 10, 0); noMoment(); render(); }); };

test('Count up picked from a rest that has run over is never orange, also after a reload', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.fastForward(100000); await expect(page.locator('#resting')).toHaveClass(/over/);
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-0'); const plain = async () => { await expect(page.locator('#restsay')).toHaveText('resting'); await expect(page.locator('#resting')).not.toHaveClass(/over/); await expect(page.locator('#restline')).toBeHidden(); };
  await plain(); await page.clock.fastForward(300000); await plain(); await page.reload(); await page.clock.runFor(1200); await plain(); await expect(page.locator('#restleft')).toHaveText(/^6:/);
});

test('the pick survives Finish and Reopen, and is gone when a workout ends by itself', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); const usual = () => page.evaluate(() => [cur()?.rest ?? null, restPref(), chosenRest, all('prefs').main.rest]);
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-60'); await log(page); await page.evaluate(() => A.finish()); await page.clock.runFor(1200); await page.evaluate(() => { noMoment(); go(''); }); await page.clock.runFor(900); expect(await usual()).toEqual([null, 90, 90, 90]);
  await tap(page, '#reopen'); expect(await usual()).toEqual([60, 60, 60, 90]); await page.clock.fastForward(5 * 36e5); await page.clock.runFor(1500); expect(await usual()).toEqual([null, 90, 90, 90]);
  await tap(page, '#go-h'); await expect(page.locator('#oc-wkrest')).toContainText('1½ min');
});
