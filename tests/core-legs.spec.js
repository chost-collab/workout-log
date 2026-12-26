// The 19 core and legs exercises added after the first 98, and plans that run out of exercises.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const kit = { u: 'kg', w: { dumbbell: [5, 10, 15] }, has: ['bench', 'bench-flat', 'bench-mid'] };
const seed = async (page, items) => { await page.evaluate(([items, kit]) => { const h = { name: 'Home', items: items || LIB.filter(x => canDo(x, kit)).map(x => x.id), kit, at: 1, seen: 99 }; localStorage.setItem('workoutlog.collections', JSON.stringify({ h })); localStorage.setItem('workoutlog.prefs', JSON.stringify({ main: { unit: 'kg', place: 'h' } })); }, [items, kit]); await page.reload(); };
const calm = page => page.waitForTimeout(650), tap = async (page, s) => { await page.locator(s).first().tap(); await calm(page); };
const plan = async (page, area, min) => { await tap(page, '#pl-h'); await page.tap('#ar-' + area); await page.tap('#li-' + min); await tap(page, '#makeplan'); };
const mins = async page => Number((await page.textContent('#plansum')).match(/About (\d+)/)[1]);

for (const area of ['Core', 'Legs']) test(`an hour of ${area.toLowerCase()} fills at home`, async ({ page }) => {
  await seed(page); await plan(page, area, 60); expect(await mins(page)).toBeGreaterThanOrEqual(50); expect(await mins(page)).toBeLessThanOrEqual(60);
  expect(await page.locator('.prow').count()).toBeGreaterThan(5); await expect(page.locator('#short')).toHaveCount(0);
});

test('a plan that runs out of exercises says so, and fills up when more are added', async ({ page }) => {
  await seed(page, ['x-sit-up', 'x-leg-raise']); await plan(page, 'Core', 60); await expect(page.locator('.prow')).toHaveCount(2); await expect(page.locator('#short')).toContainText('everything for core'); const was = await mins(page);
  await tap(page, '#addmoreex'); await expect(page.locator('#saveplace')).toBeVisible(); await tap(page, '#back'); await expect(page.locator('#short')).toBeVisible();
  await tap(page, '#addmoreex'); await page.fill('#find', 'dead bug'); await page.tap('#a-x-dead-bug'); await page.fill('#find', 'crunch'); await page.tap('#a-x-bicycle-crunch'); await tap(page, '#saveplace');
  await expect(page.locator('#plansum')).toBeVisible(); await expect(page.locator('.prow')).toHaveCount(4); expect(await mins(page)).toBeGreaterThan(was);
  // Taking one out is a choice, so there is nothing to say about it.
  await tap(page, '[id^=sx-]'); await tap(page, '#leaveout'); await expect(page.locator('.prow')).toHaveCount(3); await expect(page.locator('#short')).toHaveCount(0);
});

test('short plans stay within their time', async ({ page }) => {
  await seed(page); const over = await page.evaluate(() => { const bad = []; for (const a of Object.keys(AREAS)) for (const t of [20, 30, 45, 60]) { const { list } = makePlan([a], t, haveAt(places()[0])); if (list.length > 1 && planMins(list) > t || list.length > (t > 45 ? 8 : 5)) bad.push([a, t, planMins(list), list.length]); } return bad; });
  expect(over).toEqual([]);
});

test('every exercise has steps, a drawing, a movement and muscles, and draws all the way through', async ({ page }) => {
  const bad = await page.evaluate(() => LIB.filter(x => { const k = x.id.slice(2), v = moveViews(k); return !(HOW[k].steps.length === 3 && HOW[k].avoid && moveOf(x.id) && Object.keys(trainsOf(x.id)).length && Object.values(v).length && Object.values(v).every(a => [0, .25, .5, .75, 1].every(t => !/NaN|undefined/.test(drawMove(k, t, a, {}))))); }).map(x => x.id));
  expect(bad).toEqual([]);
});

test('the new ones are offered once at a place with equipment', async ({ page }) => {
  await seed(page, ['x-biceps-curl']); await page.evaluate(() => { const { id, ...c } = places()[0]; put('collections', id, { ...c, seen: 2 }); render(); }); await tap(page, '#go-h');
  await expect(page.locator('#offer')).toContainText('19 more exercises'); await page.tap('#addoffer'); await page.reload(); await expect(page.locator('#offer')).toHaveCount(0); expect(await page.evaluate(() => here().items.length)).toBe(20);
});
