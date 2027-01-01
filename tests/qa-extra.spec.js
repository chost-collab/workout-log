// QA checks of adding another exercise at the end of a planned workout, and of the Total lifted pictures matching the number.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
test.setTimeout(60000); // these log a whole workout
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 3, 10, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const x = (...l) => l.map(i => 'x-' + i);
const places = {
  h: { name: 'Home', items: x('push-up', 'incline-dumbbell-press', 'bench-fly', 'incline-fly', 'biceps-curl', 'incline-curl'), kit: { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: ['bench', 'bench-flat', 'bench-low', 'bench-mid'] }, keep: 'bench-low', at: 1, seen: 99 },
  g: { name: 'Gym', items: x('chest-press-machine', 'incline-dumbbell-press', 'pec-fly-machine', 'lat-pulldown', 'seated-cable-row', 'leg-press'), kit: null, at: 2 },
};
const seed = async page => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'g' } }, me: { main: { h: 170, w: 70, u: 'kg', y: 1990, sex: 'x' } } }); await page.reload(); };
const workout = page => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('workoutlog.workouts') || '{}')).at(-1));
const order = async page => (await workout(page)).plan.list.map(q => q.ex);
// Buttons that bring up another page ignore quick extra taps, so wait like a person would.
const tap = async (page, s) => { await page.tap(s); await page.waitForTimeout(900); };
const onNext = page => page.url().endsWith('#next');
const start = async (page, place) => { await seed(page); await toPlace(page, place); await tap(page, '#pl-' + place); await page.tap('#ar-Chest'); await tap(page, '#makeplan'); await tap(page, '#startplan'); if (onNext(page)) await tap(page, '.recs .rec'); };
// With one weight to choose from, the reps log the set on their own.
const log = async (page, id) => { await page.tap('#b-' + id); await page.tap('#setgo'); await page.tap('#op1'); if (await page.locator('.ask').count()) await page.tap('#op1'); await page.waitForTimeout(900); await page.clock.runFor(60000); };
const until = async (page, stop) => { for (let i = 0; i < 40 && !await stop(); i++) { if (onNext(page)) await tap(page, '.recs .rec'); else await log(page, await page.locator('.box.next .hit').first().getAttribute('data-id')); } };
const toLast = page => until(page, () => page.locator('#more').count());
const finishAll = page => until(page, async () => !onNext(page) && !await page.locator('.box.next').count());
const add = async (page, id) => { await tap(page, '#addmore'); await tap(page, '#ad-' + id); };

test('an added exercise can be swapped or left out, and its sets still count', async ({ page }) => {
  await start(page, 'g'); await toLast(page); await add(page, 'x-lat-pulldown'); await log(page, 'x-lat-pulldown');
  await tap(page, '#sx-x-lat-pulldown'); await tap(page, '#to-x-seated-cable-row'); await expect(page.locator('#b-x-seated-cable-row')).toContainText('2 sets');
  await finishAll(page); await expect(page.locator('#today')).toContainText('12 of 12 sets'); await expect(page.locator('#more')).toContainText('You’ve finished your plan');
  const before = await order(page); await add(page, 'x-leg-press'); await tap(page, '#sx-x-leg-press'); await tap(page, '#leaveout');
  await expect(page.locator('#more')).toContainText('You’ve finished your plan'); expect(await order(page)).toEqual(before);
});

test('a workout with added exercises keeps them, and gets calories, when finished and reopened', async ({ page }) => {
  await start(page, 'g'); await toLast(page); await add(page, 'x-lat-pulldown'); await finishAll(page); const before = (await workout(page)).plan.list;
  await tap(page, '#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await expect(page.locator('#saved')).toContainText('calories'); const { cal } = await workout(page); expect(cal).toBeGreaterThan(0);
  await tap(page, '#reopen'); expect((await workout(page)).plan.list).toEqual(before); await add(page, 'x-leg-press'); await finishAll(page);
  await tap(page, '#finish'); await tap(page, '#done'); await page.press('#edone', 'Enter'); await expect(page.locator('#saved')).toContainText('calories'); expect((await workout(page)).cal).toBeGreaterThanOrEqual(cal); expect(await order(page)).toHaveLength(before.length + 1);
});

test('with the bench kept in one position, adding says when it means moving it', async ({ page }) => {
  await start(page, 'h'); await toLast(page); await tap(page, '#addmore'); await expect(page.locator('main, #app').first()).toContainText('The bench stays at low slope');
  await expect(page.locator('#ad-x-biceps-curl')).not.toContainText('Bench to'); await expect(page.locator('#ad-x-incline-curl')).toContainText('Bench to medium slope');
  await tap(page, '#ad-x-bench-fly'); await expect(page.locator('#toast')).toContainText('Move the bench to flat'); expect((await order(page)).at(-1)).toBe('x-bench-fly');
});

test('adding only works near the end, survives a reload, and adds once', async ({ page }) => {
  await start(page, 'g'); await page.evaluate(() => { location.hash = '#add'; }); await expect(page.locator('h1')).toHaveText('Gym'); await page.goBack();
  await toLast(page); await tap(page, '#addmore'); await page.reload(); await expect(page.locator('h1')).toHaveText('Add another exercise');
  await page.evaluate(() => { const b = document.getElementById('ad-x-leg-press'); b.click(); b.click(); }); await page.waitForTimeout(900); expect((await order(page)).filter(id => id === 'x-leg-press')).toHaveLength(1);
  await page.tap('#b-x-leg-press'); await page.tap('#setgo'); await page.tap('#toast button'); await expect(page.locator('.ask')).toHaveCount(0); await expect(page.locator('#more')).toBeVisible(); expect(await order(page)).not.toContain('x-leg-press');
});

test('Total lifted draws one whole picture for each thing in the number, at any total', async ({ page }) => {
  await page.evaluate(places => { localStorage.setItem('workoutlog.collections', JSON.stringify(places)); }, places);
  for (const [w, r] of [[1, 1], [2, 1], [19, 10], [50, 10], [100, 12], [100, 99], [999, 99]]) {
    await page.evaluate(([w, r]) => localStorage.setItem('workoutlog.day.2026-06-03', JSON.stringify({ a: { p: 'g', ex: 'x-chest-press-machine', n: 'Chest press machine', w, r, u: 'kg', t: new Date(2026, 5, 3, 9).getTime() } })), [w, r]);
    await page.goto('./#progress'); await page.reload(); const words = await page.textContent('#liftwords'), each = Number((await page.locator('.each').allTextContents()).join('').replace(/\D/g, '')) || 1, part = page.locator('.things .hot');
    if (/%|tiny/.test(words)) { await expect(page.locator('.things > span')).toHaveCount(1); await expect(part).toHaveCount(1); } else { await expect(page.locator('.things > span'), words).toHaveCount(Math.floor(Number(words.replace(/\D/g, '')) / each)); await expect(part).toHaveCount(0); }
  }
});
