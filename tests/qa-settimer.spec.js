// QA: a set that has been stopped is never lost quietly, and the bar never leaves you with nowhere to go.
const { test, expect } = require('@playwright/test');
test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true, actionTimeout: 5000 });
const G = 'x-goblet-squat', R = 'x-dumbbell-row', B = 'x-push-up', P = 'x-plank', LONG = 'x-single-leg-romanian-deadlift';
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 10) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));
const begin = async (page, ids, prefs = {}) => {
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: [G, R, B, P, LONG], kit: null, at: 1 } }, prefs: { main: { unit: 'kg', place: 'h', rest: 60, ...prefs } } }); await page.reload();
  await page.evaluate(ids => { const l = ids?.map(i => planItem(i, 3)); window.begin(here(), l && { areas: ['Legs'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); }, ids);
};
const tap = async (page, s) => { await page.tap(s); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); }, run = (page, s) => page.clock.runFor(s * 1000);
const ask = page => page.locator('.ask .nm'), what = page => page.locator('#restnext span'), go = page => page.locator('#setgo');
const stopped = async (page, id = G) => { await tap(page, '#b-' + id); await run(page, 30); await tap(page, '#setgo'); await expect(ask(page)).toBeVisible(); };
const sets = page => page.evaluate(() => doneNow().map(s => [s.ex, s.lt]));

test('a stopped set is asked for under every filter, and still has its time', async ({ page }) => {
  await begin(page, [G, R]); await stopped(page);
  for (const f of ['#pt-fav', '#pt-Chest', '#pt-all', '#pt-plan']) { await tap(page, f); await expect(ask(page)).toHaveText(['Goblet squat']); }
  await tap(page, '#pt-Chest'); await tap(page, '#t-history'); await tap(page, '#t-home'); await expect(ask(page)).toHaveText(['Goblet squat']);
  await tap(page, '#op1'); await tap(page, '#op1'); const [[id, lt]] = await sets(page); expect(id).toBe(G); expect(lt).toBeGreaterThanOrEqual(30); expect(lt).toBeLessThan(35); await expect(ask(page)).toHaveCount(0);
});

test('skipping the rest, or leaving it long past, does not offer Start until the stopped set is logged', async ({ page }) => {
  await begin(page, [G, R]); await stopped(page); await tap(page, '#restskip'); await expect(go(page)).toBeHidden(); await expect(what(page)).toHaveText('Pick your reps');
  await tap(page, '#op1'); await expect(what(page)).toHaveText('Pick the weight'); await tap(page, '#op1'); await expect(go(page)).toHaveText('Start');
  await stopped(page); await run(page, 70); await expect(what(page)).toHaveText('Pick your reps'); await run(page, 800); await expect(go(page)).toBeHidden(); await expect(ask(page)).toBeVisible();
});

for (const plan of [[G, R], null]) test('cancelling by mistake and Undo bring back the set being timed, ' + (plan ? 'with' : 'without') + ' a plan', async ({ page }) => {
  await begin(page, plan); await page.evaluate(() => { S.part = null; render(); }); await tap(page, '#b-' + G); await run(page, 20); await tap(page, '#finish'); await tap(page, '#toast button'); await expect(page.locator('#restsay')).toHaveText('Timing your set');
  await tap(page, '#setgo'); await tap(page, '#finish'); await tap(page, '#toast button'); await expect(ask(page)).toHaveText(['Goblet squat']);
});

test('finishing says when the last set still needs its reps', async ({ page }) => {
  await begin(page, [G, R]); await stopped(page); await tap(page, '#op1'); await tap(page, '#op1'); await page.evaluate(() => noMoment()); await tap(page, '#finish'); await expect(page.locator('#done')).toBeVisible(); await expect(page.locator('#waiting')).toHaveCount(0); await tap(page, '#keep');
  await stopped(page); await tap(page, '#finish'); await expect(page.locator('#waiting')).toContainText('Goblet squat: pick your reps first'); await tap(page, '#keep'); await expect(ask(page)).toBeVisible();
});

test('the bar fits while a set waits for its reps, on a narrow screen and with large text', async ({ page }) => {
  await begin(page, [LONG, G]); await stopped(page, LONG); await run(page, 75);
  for (const [w, big] of [[412, 100], [340, 100], [340, 150]]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.addStyleTag({ content: `html{-webkit-text-size-adjust:${big}%!important}` });
    expect(await page.evaluate(() => { const b = e => $(e).getBoundingClientRect(), a = b('restleft'), n = b('restnext'); return [a.right <= n.left, n.right <= innerWidth, n.width > 60, document.documentElement.scrollWidth <= innerWidth]; }), `${w} ${big}`).toEqual(Array(4).fill(true));
  }
});

test('undoing a swap also lets go of a set stopped on the exercise it brought in', async ({ page }) => {
  await begin(page, [G, R]); await tap(page, '#sx-' + G); await page.evaluate(() => A.swapto({ from: 'x-goblet-squat', id: 'x-push-up' })); await run(page, 1); await expect(page.locator('#toast')).toContainText('Swapped to Push-up');
  await page.tap('#b-' + B); await page.waitForTimeout(700); await page.tap('#setgo'); await expect(ask(page)).toHaveText(['Push-up']); await page.tap('#toast button'); await expect(ask(page)).toHaveCount(0); await expect(page.locator('#restsay')).toHaveText('Ready'); await expect(page.locator('#restnext b')).toHaveText('Goblet squat');
});
