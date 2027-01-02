// Shopping advice for a place with an equipment list.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const seed = async (page, kit, lifts = {}, main = {}) => { await page.evaluate(([kit, lifts, main]) => {
  const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), d = new Date(Date.now() - 2 * 864e5), day = {}; Object.entries(lifts).forEach(([ex, [w, r]], j) => { for (let q = 0; q < 3; q++) day[ex + q] = { p: 'h', s: 'w', ex: 'x-' + ex, n: ex, w, r, u: 'kg', t: +d + (j * 3 + q) * 6e4 }; });
  s('collections', { h: { name: 'Home', items: ['x-push-up', ...Object.keys(lifts).map(i => 'x-' + i)], at: 2, seen: 99, kit: { u: 'kg', w: {}, has: [], mid: 1, ...kit } }, g: { name: 'Gym', items: ['x-leg-press'], at: 1, seen: 99, kit: null } }); s('prefs', { main: { unit: 'kg', place: 'h', ...main } });
  s('day.' + [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'), day); s('workouts', { w: { p: 'h', n: 'Home', at: +d, end: +d + 36e5 } }); }, [kit, lifts, main]); await page.reload(); };
const keys = page => page.evaluate(() => shopFor(places().find(c => c.kit)).map(g => g.key));
const mine = { w: { dumbbell: [5, 10, 16] }, has: ['bench', 'bench-flat', 'bench-mid'] };

const all = page => page.evaluate(() => shopFor(places().find(c => c.kit)).map(({ key, tier, helps, need, now, why }) => ({ key, tier, helps, need, now, why }))), tier = async (page, t) => (await all(page)).filter(g => g.tier === t).map(g => g.key);

test('a weight is only suggested once it can be lifted, and until then it says what it takes', async ({ page }) => {
  // 12.5 kg x 8 takes about 10 kg x 18, and 20 kg x 8 takes about 16 kg x 18.
  await seed(page, { w: { dumbbell: [4, 10, 16] }, has: ['bench', 'bench-flat', 'bench-mid'] }, { 'overhead-press': [10, 11], 'incline-dumbbell-press': [16, 10], 'reverse-fly': [10, 7], 'incline-fly': [10, 7] });
  let l = await all(page); expect(await tier(page, 'now')).toEqual(['bar', 'db-7.5']); expect(l.find(g => g.key === 'db-7.5').helps).toEqual(expect.arrayContaining(['x-reverse-fly', 'x-incline-fly'])); expect(l.find(g => g.key === 'db-7.5').why).toContain('7 reps of reverse fly with 10 kg');
  expect(l.filter(g => g.tier === 'later').map(g => [g.key, g.now, g.need])).toEqual([['db-12.5', 11, 18], ['db-20', 10, 18]]);
  await seed(page, { w: { dumbbell: [4, 10, 16] }, has: ['bench', 'bench-flat', 'bench-mid', 'bar'] }, { 'overhead-press': [10, 19], 'incline-dumbbell-press': [16, 18] }); l = await all(page); // strong enough now
  for (const [k, id] of [['db-12.5', 'x-overhead-press'], ['db-20', 'x-incline-dumbbell-press']]) { const g = l.find(g => g.key === k); expect(g.tier).toBe('now'); expect(g.helps).toContain(id); expect(g.why).toContain('ready for more'); }
});

test('equipment goes by what it adds', async ({ page }) => {
  await seed(page, mine, { 'biceps-curl': [10, 15] }); expect((await tier(page, 'now'))[0]).toBe('bar'); expect((await tier(page, 'skip')).sort()).toEqual(['band', 'barbell', 'dips', 'kettlebell', 'step']); expect(await keys(page)).not.toContain('bench');
  await seed(page, mine); expect((await keys(page)).filter(k => /^db/.test(k))).toEqual([]); // nothing lifted, so nothing to go by
  await seed(page, {}); expect((await keys(page))[0]).toBe('db-7.5'); // nothing yet: dumbbells first
  await seed(page, {}, {}, { unit: 'lb' }); expect((await keys(page))[0]).toBe('db-15');
});

test('the page says why and what it unlocks, with no links or prices, and fits', async ({ page }) => {
  await seed(page, mine, { 'overhead-press': [10, 12], 'biceps-curl': [10, 15] }); await toPlace(page, 'h'); await page.tap('#ed-h'); await expect(page.locator('#shoprow')).toContainText('First pick: pull-up bar'); await page.tap('#shoprow');
  await expect(page.locator('.bd')).toContainText('pull down from above'); await expect(page.locator('.unl button')).toHaveCount(3); await page.tap('[id="by-db-12_5"]'); await expect(page.locator('.bd')).toHaveCount(1); await expect(page.locator('.bd')).toContainText('too few to build on'); await expect(page.locator('#skips')).toContainText('Each adds one exercise');
  expect(await page.locator('main a').count()).toBe(0); expect(await page.locator('main').innerText()).not.toMatch(/£|\$/);
  for (const w of [330, 412]) { await page.setViewportSize({ width: w, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); }
  await page.tap('#by-bar'); await page.tap('#un-x-chin-up'); await expect(page.locator('h1')).toHaveText('Chin-up');
});

test('having it adds it and its exercises, with Undo', async ({ page }) => {
  await seed(page, mine, { 'overhead-press': [10, 12] }); await page.evaluate(() => go('shop/h')); const kit = () => page.evaluate(() => { const c = places().find(c => c.id === 'h'); return [c.kit.has.includes('bar'), c.items.includes('x-pull-up'), kitList(c.kit, 'dumbbell').map(x => conv(...x))]; });
  await page.tap('#bought'); expect(await kit()).toEqual([true, true, [5, 10, 16]]); await expect(page.locator('#toast')).toContainText('3 new exercises'); expect(await keys(page)).not.toContain('bar');
  await page.tap('#toast button'); expect(await kit()).toEqual([false, false, [5, 10, 16]]);
  await page.evaluate(() => { S.buy = 'db-12.5'; render(); }); await page.tap('#bought'); expect((await kit())[2]).toEqual([5, 10, 12.5, 16]); expect(await keys(page)).not.toContain('db-12.5');
  await page.evaluate(() => A.bought({ k: 'kettlebell' })); await expect(page.locator('#kit-kettlebell')).toBeVisible(); // which weights?
});

test('anything can go to the bottom, stays there and comes back', async ({ page }) => {
  await seed(page, { w: { dumbbell: [4, 10, 16] }, has: ['bench', 'bench-flat', 'bench-mid'] }, { 'reverse-fly': [10, 7], 'incline-fly': [10, 7] }); await page.evaluate(() => go('shop/h')); await expect(page.locator('.bestbuy')).toContainText('Pull-up bar');
  await page.tap('#notbuy'); await expect(page.locator('.bestbuy')).toContainText('7.5 kg dumbbells'); await expect(page.locator('.buy').last()).toContainText('Pull-up bar'); await expect(page.locator('#toast')).toContainText('Moved to the bottom'); await page.reload(); await expect(page.locator('#bk-bar')).toBeVisible();
  expect(await page.evaluate(() => [readBackup(backupText()).collections.h.skip, shopLine(places().find(c => c.id === 'h'))])).toEqual([['bar'], 'First pick: a pair of 7.5 kg dumbbells']);
  await page.tap('#notbuy'); expect(await tier(page, 'now')).toEqual([]); await expect(page.locator('main')).toContainText('You’re well set up'); await expect(page.locator('.mvb')).toHaveCount(2); // no other weight for that gap takes its place
  await page.evaluate(() => { const c = all('collections').h; put('collections', 'h', { ...c, skip: ['bar', 'db-6'] }); render(); }); await expect(page.locator('.mvb')).toHaveCount(2); // one hidden before the sums changed
  await page.tap('#bk-db-7_5'); await expect(page.locator('.bestbuy')).toContainText('7.5 kg'); await page.tap('#bk-bar'); await expect(page.locator('.bestbuy')).toContainText('Pull-up bar'); await expect(page.locator('.mvb')).toHaveCount(0); await page.tap('#toast button'); await expect(page.locator('#bk-bar')).toBeVisible();
});

test('it is only for places with an equipment list, and works during a workout somewhere else', async ({ page }) => {
  await seed(page, mine, { 'biceps-curl': [10, 15] }); await toPlace(page, 'g'); await page.tap('#ed-g'); await expect(page.locator('#e-kit')).toBeVisible(); await expect(page.locator('#shoprow')).toHaveCount(0); await page.tap('#back');
  await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#t-progress'); await page.tap('#shop-h'); await expect(page.locator('h1')).toHaveText('What to buy next'); await page.evaluate(() => A.bought({ k: 'barbell' })); await expect(page.locator('#toast')).toContainText('Finish this workout first');
});

test('a plan at your own place never asks what is busy, and a gym still does', async ({ page }) => {
  await seed(page, mine, { 'biceps-curl': [10, 10], 'overhead-press': [10, 10] }); const plan = id => page.evaluate(id => { const c = places().find(c => c.id === id); setPref({ place: id }); S.plan = { p: id, areas: ['Arms'], limit: 0, swaps: [], list: c.items.slice(-2).map(i => planItem(i, 1)) }; history.replaceState(null, '', '#'); go('plan/list'); }, id);
  await plan('h'); await page.tap('#startplan'); await expect(page.locator('#finish')).toBeVisible(); await page.waitForTimeout(400); expect(await page.evaluate(() => route())).toBe('');
  const first = page.locator('.box.next .hit'); const was = await first.getAttribute('id'); await first.tap(); await page.tap('#setgo'); await page.tap('#op1'); await page.waitForTimeout(900); await page.tap('#op1'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => route())).toBe(''); await expect(page.locator('.box.next .hit')).not.toHaveId(was);
  await page.evaluate(() => { const w = cur(); putWorkout(w.id, { ...w, end: Date.now() }); const c = places().find(c => c.id === 'g'), { id, ...o } = c; put('collections', id, { ...o, items: ['x-leg-press', 'x-chest-press-machine'] }); }); await plan('g'); await page.tap('#startplan'); await expect(page.locator('h1')).toHaveText('Where do you want to start?'); await expect(page.locator('main')).toContainText('If it’s busy');
});
