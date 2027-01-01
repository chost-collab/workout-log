// Changing the rest length partway through a workout, from the button at the top.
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

test('a new length changes this rest and the ones after it, and only for this workout', async ({ page }) => {
  await seed(page); await expect(page.locator('#oc-wkrest')).toHaveCount(0); await tap(page, '#go-h'); await expect(page.locator('#oc-wkrest')).toContainText('1½ min'); await expect(page.locator('.rrow')).toHaveCount(0);
  await log(page); await page.clock.runFor(20000); expect(await left(page)).toBe(70);
  await tap(page, '#oc-wkrest'); await expect(page.locator('.rrow button')).toHaveText(['1 min', '1½ min', '2 min', 'Count up']); await expect(page.locator('#wr-90')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, '#wr-120'); await expect(page.locator('.rrow')).toHaveCount(0); await expect(page.locator('#oc-wkrest')).toContainText('2 min'); const l = await left(page); expect(l).toBeGreaterThan(94); expect(l).toBeLessThan(101);
  await page.reload(); await expect(page.locator('#oc-wkrest')).toContainText('2 min'); await log(page); expect(await left(page)).toBe(120); expect(await page.evaluate(() => chosenRest)).toBe(120);
  await page.evaluate(() => A.finish()); await page.clock.runFor(900); await page.evaluate(() => { noMoment(); go(''); }); await tap(page, '#go-h'); await expect(page.locator('#oc-wkrest')).toContainText('1½ min'); expect(await page.evaluate(() => all('prefs').main.rest)).toBe(90);
});

test('it works before the first set, replaces −15 and +15, and leaves a skipped rest skipped', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await tap(page, '#oc-wkrest'); await tap(page, '#wr-60'); await log(page); expect(await left(page)).toBe(60);
  await tap(page, '#restmore'); expect(await left(page)).toBeGreaterThan(70); await tap(page, '#oc-wkrest'); await tap(page, '#wr-90'); expect(await left(page)).toBeLessThanOrEqual(90); expect(await left(page)).toBeGreaterThan(80);
  await tap(page, '#restskip'); await expect(page.locator('#restsay')).toHaveText('Ready'); await tap(page, '#oc-wkrest'); await tap(page, '#wr-120'); await expect(page.locator('#restsay')).toHaveText('Ready'); await log(page); await expect(page.locator('#resting')).toBeVisible(); expect(await left(page)).toBe(120);
});

test('switching to Count up and back, and to a length that has already passed', async ({ page }) => {
  await seed(page); await tap(page, '#go-h'); await log(page); await page.clock.runFor(70000);
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-0'); await expect(page.locator('#restsay')).toHaveText('resting'); await expect(page.locator('#resting')).not.toHaveClass(/over/); await expect(page.locator('#restleft')).toHaveText(/^1:1/); await expect(page.locator('#restmore')).toBeHidden();
  await tap(page, '#oc-wkrest'); await tap(page, '#wr-60'); await expect(page.locator('#resting')).toHaveClass(/over/); await tap(page, '#oc-wkrest'); await tap(page, '#wr-120'); await expect(page.locator('#restsay')).toHaveText('rest left');
});

test('mat workouts offer their own lengths, the time to go follows, and it is all in a backup', async ({ page }) => {
  await seed(page); await page.evaluate(() => { go('mat'); }); await tap(page, '#matmake'); await tap(page, '#startplan'); await expect(page.locator('#oc-wkrest')).toContainText('30 sec'); const go1 = await page.locator('#mins').textContent();
  await tap(page, '#oc-wkrest'); await expect(page.locator('.rrow button')).toHaveText(['30 sec', '1 min', '1½ min', 'Count up']); await tap(page, '#wr-90'); const n = s => +s.match(/about (\d+)/)[1]; expect(n(await page.locator('#mins').textContent())).toBeGreaterThan(n(go1));
  const r = await page.evaluate(() => { const id = cur().id; addSet(cur().plan.list[0].ex, 10, 0); const t = backupText(), bad = JSON.parse(t); bad.workouts[id].rest = 45; return [readBackup(t).workouts[id].rest, 'rest' in readBackup(JSON.stringify(bad)).workouts[id], all('prefs').main.matrest ?? null]; });
  expect(r).toEqual([90, false, null]);
});

test('a long place name and a narrow phone still fit', async ({ page }) => {
  await seed(page, {}, 'The leisure centre in to'); await page.setViewportSize({ width: 360, height: 780 }); await tap(page, '#go-h'); await tap(page, '#oc-wkrest'); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  const [a, b, c] = await page.evaluate(() => ['.head h1', '#oc-wkrest', '#finish'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right]; })); expect(a[1]).toBeLessThanOrEqual(b[0]); expect(b[1]).toBeLessThanOrEqual(c[0]); expect(c[1]).toBeLessThanOrEqual(360);
});
