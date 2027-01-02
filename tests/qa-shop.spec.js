// QA: what to buy next keeps its promises, and nothing is suggested on a shaky guess.
const { test, expect } = require('@playwright/test');
test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true, actionTimeout: 5000 });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));
const KIT = { u: 'kg', w: { dumbbell: [4, 10, 16] }, has: ['bench', 'bench-flat', 'bench-mid'] };
const seed = async (page, sets, kit = KIT) => {
  await page.evaluate(([sets, kit]) => {
    const put = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), t = Date.now() - 864e5, day = {};
    put('collections', { h: { name: 'Home', items: LIB.filter(x => canDo(x, kit)).map(x => x.id), kit, at: 1, seen: 99 } }); put('prefs', { main: { unit: kit.u, place: 'h', rest: 60 } }); put('workouts', { w1: { p: 'h', n: 'Home', at: t - 9e5, end: t + 9e5 } });
    sets.forEach(([ex, w, r], i) => { day['s' + i] = { p: 'h', s: 'w1', ex, n: ex, w, r, u: kit.u, t: t + i * 1e4 }; }); put('day.' + dayId(new Date(t)), day);
  }, [sets, kit]); await page.reload();
};
const dumbbells = page => page.evaluate(() => shopFor(places().find(c => c.kit)).filter(g => /^db/.test(g.key)).map(({ key, tier, need, from, helps, why }) => ({ key, tier, need, from, helps, why })));
const SETS = [['x-overhead-press', 10, 11], ['x-incline-dumbbell-press', 16, 10], ['x-reverse-fly', 10, 7], ['x-incline-fly', 10, 7]];

test('reaching the reps named under Later brings up that same weight', async ({ page }) => {
  for (const [u, own, id, r] of [['kg', [4, 25], 'x-incline-dumbbell-press', 8], ['lb', [3, 8, 55], 'x-incline-dumbbell-press', 10], ['lb', [3, 20, 25, 45], 'x-seated-calf-raise', 10], ['kg', [4, 10, 16], 'x-incline-dumbbell-press', 11], ['kg', [4, 10, 16], 'x-overhead-press', 11]]) {
    const kit = { ...KIT, u, w: { dumbbell: own } }, w = id === 'x-overhead-press' ? 10 : own.at(-1); await seed(page, [[id, w, r]], kit);
    const was = (await dumbbells(page)).find(g => g.from === w); expect(was?.tier, id + w + u).toBe('later'); await seed(page, [[id, w, was.need]], kit);
    const now = (await dumbbells(page)).find(g => g.key === was.key); expect(now?.tier, was.key + u).toBe('now'); expect(now.helps).toContain(id);
  }
});

test('buying the suggested pair does not bring up another for the same gap on guesses', async ({ page }) => {
  await seed(page, SETS); expect((await dumbbells(page)).find(g => g.tier === 'now').key).toBe('db-7.5'); const before = await page.evaluate(() => JSON.stringify(all('collections').h));
  await page.evaluate(() => go('shop/h')); await page.tap('#by-db-7_5'); await page.waitForTimeout(700); await page.tap('#bought'); expect((await dumbbells(page)).filter(g => g.tier === 'now')).toEqual([]);
  await page.tap('#toast button'); expect(await page.evaluate(() => JSON.stringify(all('collections').h))).toBe(before);
});

test('an odd name is shown as typed, and a new name is used straight away', async ({ page }) => {
  await seed(page, SETS); const name = '<img src=x onerror=boom()>&"Fly'; await page.evaluate(name => { go('shop/h'); S.buy = 'db-7.5'; put('exercises', 'x-reverse-fly', { ...all('exercises')['x-reverse-fly'], name }); render(); }, name);
  await expect(page.locator('.bd p').first()).toContainText(name.toLowerCase()); await expect(page.locator('.unl span').first()).toHaveText(name); await expect(page.locator('main img')).toHaveCount(0);
});

test('the first screen names the same thing as the page, also after moving it down', async ({ page }) => {
  await seed(page, SETS);
  for (const k of ['bar', 'db-7.5', null]) {
    const top = await page.evaluate(() => topBuy(here())?.key ?? null); expect(top).toBe(k); const main = page.locator('main'); await page.evaluate(() => { if (route()) leave(); }); await page.waitForTimeout(300);
    if (k) await expect(main).toContainText('Best buy: ' + (k === 'bar' ? 'pull-up bar' : 'a pair of 7.5 kg dumbbells')); else await expect(main).not.toContainText('Best buy');
    await page.evaluate(() => go('shop/h')); if (k) { await expect(page.locator('.bestbuy b').first()).toContainText(k === 'bar' ? 'Pull-up bar' : '7.5 kg'); await page.evaluate(k => A.notbuy({ k }), k); } else await expect(main).toContainText('You’re well set up');
  }
});
