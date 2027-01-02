// Timing a set: the first tap on a box starts it, the second stops it, starts the rest and asks for the reps and weight. The bar is always there.
const { test, expect } = require('@playwright/test');
test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
const NOW = new Date(2026, 5, 5, 10).getTime(), G = 'x-goblet-squat', R = 'x-dumbbell-row', P = 'x-plank', B = 'x-push-up', LONG = 'x-single-leg-romanian-deadlift';
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: NOW }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const seed = async (page, prefs = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: { h: { name: 'Home', items: [G, R, P, B, LONG], kit: null, at: 1 } }, prefs: { main: { unit: 'kg', place: 'h', rest: 60, ...prefs } } }); await page.reload(); };
const start = (page, ids, more = {}) => page.evaluate(([ids, more]) => { const l = ids?.map(i => planItem(i, 2)); begin(here(), l && { areas: ['Legs'], limit: 0, list: l, start: l, swaps: [], log: [], ...more }); show(); }, [ids, more]);
const add = (page, id, r, w) => page.evaluate(([id, r, w]) => { addSet(id, r, w); noMoment(); render(); }, [id, r, w]);
const tap = async (page, s) => { await page.tap(s); await page.waitForTimeout(700); }, run = (page, s) => page.clock.runFor(s * 1000);
const bar = page => page.locator('#resting'), num = page => page.locator('#restleft'), go = page => page.locator('#setgo'), name = page => page.locator('#restnext b'), sets = page => page.evaluate(() => doneNow().map(({ ex, r, lt, t }) => ({ ex, r, lt, t })));

test('tap to start, tap to stop: the rest runs from the second tap and the set keeps how long it took', async ({ page }) => {
  await seed(page); await start(page, [G, R]); await expect(num(page)).toHaveText('0:00'); await expect(name(page)).toHaveText('Goblet squat'); await expect(go(page)).toHaveText('Start');
  await tap(page, '#b-' + G); await expect(page.locator('.box.next .tag')).toHaveText('Now'); await expect(page.locator('.ask')).toHaveCount(0); await run(page, 38); await expect(num(page)).toHaveText(/^0:3[89]$/); await expect(go(page)).toHaveText('Done'); expect(await sets(page)).toEqual([]);
  await tap(page, '#b-' + G); await expect(page.locator('.ask')).toBeVisible(); await run(page, 10); await expect(num(page)).toHaveText(/^0:(50|4\d)$/); await expect(go(page)).toBeHidden(); // resting while the reps are picked
  await tap(page, '#op1'); await run(page, 5); if (await page.locator('.ask').count()) await tap(page, '#op1'); await page.evaluate(() => noMoment()); await expect(num(page)).toHaveText(/^0:4[0-5]$/); // picking did not start it again
  const [s] = await sets(page); expect(s.lt).toBeGreaterThanOrEqual(38); expect(s.lt).toBeLessThan(42);
  await run(page, 60); await expect(num(page)).toHaveText(/^\+0:1\d$/); await expect(go(page)).toHaveText('Start'); await tap(page, '#setgo'); await expect(bar(page)).not.toHaveClass(/over/); await expect(num(page)).toHaveText(/^0:0\d$/); await expect(page.locator('#restnext span')).toContainText('Set 2 of');
});

test('the bar does the same, and Cancel and Back do not lose the count', async ({ page }) => {
  await seed(page); await start(page, [G, R]); await tap(page, '#setgo'); await run(page, 20); await tap(page, '#setcancel'); await expect(num(page)).toHaveText('0:00'); await tap(page, '#toast button'); await expect(num(page)).toHaveText(/^0:2\d$/);
  await tap(page, '#setgo'); await expect(page.locator('.ask')).toBeVisible(); await expect(page.locator('#restsay')).toHaveText('rest left'); await run(page, 10); await tap(page, '#bk'); await expect(go(page)).toHaveText('Done'); await expect(num(page)).toHaveText(/^0:3\d$/);
  await page.reload(); await expect(num(page)).toHaveText(/^0:3\d$/); await tap(page, '#setgo'); await page.reload(); await expect(page.locator('.ask')).toBeVisible(); // kept over a reload, also while picking
  await tap(page, '#t-history'); await tap(page, '#t-home'); await expect(page.locator('.ask')).toBeVisible();
});

test('another box times that one instead, and it can be undone', async ({ page }) => {
  await seed(page); await start(page, [G, R]); await tap(page, '#b-' + G); await run(page, 15); await tap(page, '#b-' + R); await expect(name(page)).toHaveText('Dumbbell row'); await expect(num(page)).toHaveText(/^0:0\d$/); await expect(page.locator('.box.next')).toHaveCount(1); await expect(page.locator('#toast')).toContainText('Now timing Dumbbell row');
  await tap(page, '#toast button'); await expect(name(page)).toHaveText('Goblet squat'); await expect(num(page)).toHaveText(/^0:1\d$/);
  await tap(page, '#sx-' + G); await page.evaluate(() => A.swapto({ from: 'x-goblet-squat', id: 'x-push-up' })); await run(page, 2); await expect(page.locator('.tag', { hasText: 'Now' })).toHaveCount(0); await expect(num(page)).toHaveText('0:00');
});

test('holds and until failure keep their own timers, and a finished workout leaves nothing running', async ({ page }) => {
  await seed(page); await start(page, [P, G]); await tap(page, '#setgo'); await expect(page.locator('.ask')).toBeVisible(); await expect(page.locator('#op1')).toContainText('sec'); await tap(page, '#bk');
  await page.evaluate(() => { const w = cur(), l = w.plan.list.slice(1).map(q => ({ ...q, sets: 1 })); setPlan(w.id, { ...w.plan, list: l, fail: l[0].ex }); render(); }); await tap(page, '#b-' + G); expect(page.url()).toContain('#fail/' + G); await page.evaluate(() => leave()); await run(page, 1);
  await page.evaluate(() => { const w = cur(); setPlan(w.id, { ...w.plan, fail: '' }); render(); }); await tap(page, '#b-' + G); await page.tap('#setgo'); await add(page, G, 12, 16); await expect(name(page)).toBeHidden(); await run(page, 1); await tap(page, '#restskip'); await expect(name(page)).toHaveText('Plan done'); await expect(go(page)).toBeHidden();
  await page.evaluate(() => { S.part = null; render(); }); await tap(page, '#b-' + R); await page.evaluate(() => A.finish()); await run(page, 2); expect(await page.evaluate(() => S.set)).toBeNull();
});

test('no plan: tap an exercise first, then the same again; counting up can start the next set', async ({ page }) => {
  await seed(page, { rest: 0 }); await start(page); await expect(name(page)).toHaveText('Tap an exercise'); await expect(go(page)).toBeHidden(); await add(page, G, 12, 16); await run(page, 90); await expect(num(page)).toHaveText(/^1:3\d$/); await expect(page.locator('#restsay')).toHaveText('resting'); await expect(go(page)).toHaveText('Start');
  await tap(page, '#setgo'); await expect(name(page)).toHaveText('Goblet squat'); await expect(go(page)).toHaveText('Done');
});

test('a superset goes straight on, and the time a set took is in a backup', async ({ page }) => {
  await seed(page); await start(page, [G, R], { pairs: [[G, R]] }); await tap(page, '#setgo'); await run(page, 25); await tap(page, '#setgo'); await expect(num(page)).toHaveText('No rest yet'); await expect(go(page)).toBeHidden(); await add(page, G, 12, 16);
  await expect(page.locator('#restsay')).toContainText('Straight on to Dumbbell row'); await tap(page, '#setgo'); await expect(name(page)).toHaveText('Dumbbell row'); await expect(go(page)).toHaveText('Done');
  const lt = await page.evaluate(() => { const o = {}; for (const k of ['collections', 'prefs', 'workouts']) o[k] = all(k); const d = dayId(); return Object.values(readBackup(JSON.stringify({ format: 'workout-log-backup', v: 1, exercises: {}, ...o, days: { [d]: setsOf(d) } })).days[d])[0].lt; }); expect(lt).toBeGreaterThanOrEqual(25);
});

test('a set over midnight is saved on the day it ended, and the bar fits a narrow screen or large text', async ({ page }) => {
  await seed(page); await start(page, [LONG, G]); await tap(page, '#setgo');
  for (const [w, big] of [[412, 100], [330, 100], [412, 150], [340, 130]]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.addStyleTag({ content: `html{-webkit-text-size-adjust:${big}%!important}` });
    expect(await page.evaluate(() => { const b = e => $(e).getBoundingClientRect(), [a, n, c, g] = ['restleft', 'restnext', 'setcancel', 'setgo'].map(b); return [a.right <= n.left, n.right <= c.left, c.right <= g.left, g.right <= innerWidth, n.width > 60, document.documentElement.scrollWidth <= innerWidth]; }), `${w} ${big}`).toEqual(Array(6).fill(true));
  }
  await page.setViewportSize({ width: 412, height: 891 }); await page.evaluate(() => { const t = new Date(2026, 5, 5, 23, 59, 50).getTime(); S.set = { ...S.set, at: t - 30000, end: t }; render(); }); await page.clock.setFixedTime(new Date(2026, 5, 6, 0, 0, 20)); await page.evaluate(id => addSet(id, 10, 10), LONG); expect(await page.evaluate(() => Object.keys(setsOf('2026-06-05')).length)).toBe(1);
});

test('a set that is stopped but has no reps yet is not lost when something else is tapped', async ({ page }) => {
  const ask = id => page.locator('.ask', { hasText: id }); await seed(page); await start(page); await tap(page, '#b-' + G); await run(page, 30); await tap(page, '#setgo'); await expect(ask('Goblet squat')).toBeVisible();
  // Another exercise: it says so, and Undo asks for the reps again.
  await tap(page, '#b-' + R); await expect(page.locator('#toast')).toContainText('Goblet squat wasn’t logged'); await tap(page, '#toast button'); await expect(ask('Goblet squat')).toBeVisible();
  // A hold, and back: still asking, and not timing the old set again.
  await tap(page, '#b-' + P); await expect(ask('Plank')).toBeVisible(); await tap(page, '#bk'); await expect(ask('Goblet squat')).toBeVisible(); await expect(page.locator('#restsay')).toHaveText('rest left');
  // A hold that is logged first: the reps are asked for after it.
  await add(page, P, 30, 0); await expect(ask('Goblet squat')).toBeVisible(); await add(page, G, 12, 16); await expect(page.locator('.ask')).toHaveCount(0); expect((await sets(page)).map(s => s.ex).sort()).toEqual([G, P].sort());
});

test('going until failure from a stopped set logs it once, and going back still asks for its reps', async ({ page }) => {
  await seed(page); await start(page); await add(page, B, 10, 0); await tap(page, '#b-' + B); await run(page, 30); await tap(page, '#setgo'); await tap(page, '#tofail'); expect(page.url()).toContain('#fail/' + B);
  await page.evaluate(() => leave()); await expect(page.locator('.ask')).toBeVisible(); await tap(page, '#tofail'); await page.evaluate(() => { S.fail.r = 20; A.failsave(); }); expect((await sets(page)).map(s => s.r)).toEqual([10, 20]);
  await page.evaluate(() => leave()); await expect(page.locator('#b-' + B)).toBeVisible(); await expect(page.locator('.ask')).toHaveCount(0);
});

test('a skipped rest stays skipped after a reload', async ({ page }) => {
  const say = page.locator('#restsay'); await seed(page); await start(page); await add(page, G, 12, 16); await expect(say).toHaveText('rest left'); await tap(page, '#restskip'); await expect(say).toHaveText('Ready'); await page.reload(); await expect(say).toHaveText('Ready');
});
