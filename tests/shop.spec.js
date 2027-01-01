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

test('it picks weights from the gaps and the sets, and equipment from what it adds', async ({ page }) => {
  await seed(page, mine, { 'overhead-press': [10, 12], 'biceps-curl': [10, 15], 'dumbbell-row': [16, 12], 'lateral-raise': [5, 15] });
  const l = await keys(page); expect(l.slice(0, 4).sort()).toEqual(['bar', 'db-12.5', 'db-20', 'db-7.5']); expect(l).not.toContain('bench'); expect(l.at(-1)).not.toBe('bar');
  await seed(page, { w: { dumbbell: [10, 12.5, 15] }, has: ['bar', 'step', 'band', 'dips', 'bench'] }, { 'biceps-curl': [10, 8] }); expect(await keys(page)).toEqual(['barbell', 'kettlebell']);
  await seed(page, {}); expect((await keys(page))[0]).toBe('db-7.5'); // nothing yet: dumbbells first
  await seed(page, {}, {}, { unit: 'lb' }); expect((await keys(page))[0]).toBe('db-15');
});

test('the page says why and what it unlocks, with no links or prices', async ({ page }) => {
  await seed(page, mine, { 'overhead-press': [10, 12], 'biceps-curl': [10, 15] }); await toPlace(page, 'h'); await page.tap('#ed-h'); await expect(page.locator('#shoprow')).toContainText('First pick: pull-up bar'); await page.tap('#shoprow'); await page.tap('[id="by-db-12_5"]');
  await expect(page.locator('.bd')).toContainText('from 10 straight to 16 kg, which is 60% more'); await page.tap('#by-bar'); await expect(page.locator('.unl button')).toHaveCount(4); await expect(page.locator('.bd')).toHaveCount(1);
  expect(await page.locator('main a').count()).toBe(0); expect(await page.locator('main').innerText()).not.toMatch(/£|\$/); await page.tap('#by-step'); await expect(page.locator('.bd')).toContainText('bottom stair');
  await page.tap('#un-x-step-up'); await expect(page.locator('h1')).toHaveText('Step-up');
});

test('having it adds it and its exercises, and it can be hidden, undone and kept in a backup', async ({ page }) => {
  await seed(page, mine, { 'biceps-curl': [10, 15] }); await page.evaluate(() => go('shop/h')); const kit = () => page.evaluate(() => { const c = places().find(c => c.id === 'h'); return [c.kit.has.includes('bar'), c.items.includes('x-pull-up'), kitList(c.kit, 'dumbbell').map(x => conv(...x))]; });
  await page.evaluate(() => { S.buy = 'bar'; render(); }); await page.tap('#bought'); expect(await kit()).toEqual([true, true, [5, 10, 16]]); await expect(page.locator('#toast')).toContainText('4 new exercises'); expect(await keys(page)).not.toContain('bar');
  await page.tap('#toast button'); expect(await kit()).toEqual([false, false, [5, 10, 16]]);
  await page.evaluate(() => { S.buy = 'db-12.5'; render(); }); await page.tap('#bought'); expect((await kit())[2]).toEqual([5, 10, 12.5, 16]); expect(await keys(page)).not.toContain('db-12.5');
  await page.evaluate(() => { S.buy = 'bar'; render(); }); await page.tap('#notbuy'); expect(await keys(page)).not.toContain('bar'); expect(await page.evaluate(() => readBackup(backupText()).collections.h.skip)).toEqual(['bar']);
  await page.tap('#buyall'); expect(await keys(page)).toContain('bar');
  await page.evaluate(() => { S.buy = 'kettlebell'; render(); }); await page.tap('#bought'); await expect(page.locator('#kit-kettlebell')).toBeVisible(); // which weights?
});

test('it is only for places with an equipment list, and works during a workout somewhere else', async ({ page }) => {
  await seed(page, mine, { 'biceps-curl': [10, 15] }); await toPlace(page, 'g'); await page.tap('#ed-g'); await expect(page.locator('#e-kit')).toBeVisible(); await expect(page.locator('#shoprow')).toHaveCount(0); await page.tap('#back');
  await toPlace(page, 'g'); await page.tap('#go-g'); await page.tap('#t-progress'); await page.tap('#shop-h'); await expect(page.locator('h1')).toHaveText('What to buy next'); await page.evaluate(() => { S.buy = 'barbell'; render(); }); await page.tap('#bought'); await expect(page.locator('#toast')).toContainText('Finish this workout first');
});

test('a plan at your own place never asks what is busy, and a gym still does', async ({ page }) => {
  await seed(page, mine, { 'biceps-curl': [10, 10], 'overhead-press': [10, 10] }); const plan = id => page.evaluate(id => { const c = places().find(c => c.id === id); setPref({ place: id }); S.plan = { p: id, areas: ['Arms'], limit: 0, swaps: [], list: c.items.slice(-2).map(i => planItem(i, 1)) }; history.replaceState(null, '', '#'); go('plan/list'); }, id);
  await plan('h'); await page.tap('#startplan'); await expect(page.locator('#finish')).toBeVisible(); await page.waitForTimeout(400); expect(await page.evaluate(() => route())).toBe('');
  const first = page.locator('.box.next .hit'); const was = await first.getAttribute('id'); await first.tap(); await page.tap('#setgo'); await page.tap('#op1'); await page.waitForTimeout(900); await page.tap('#op1'); await page.waitForTimeout(400);
  expect(await page.evaluate(() => route())).toBe(''); await expect(page.locator('.box.next .hit')).not.toHaveId(was);
  await page.evaluate(() => { const w = cur(); putWorkout(w.id, { ...w, end: Date.now() }); const c = places().find(c => c.id === 'g'), { id, ...o } = c; put('collections', id, { ...o, items: ['x-leg-press', 'x-chest-press-machine'] }); }); await plan('g'); await page.tap('#startplan'); await expect(page.locator('h1')).toHaveText('Where do you want to start?'); await expect(page.locator('main')).toContainText('If it’s busy');
});
