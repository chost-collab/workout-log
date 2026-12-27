// Deleting a whole workout from History or from its own page, with Undo.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
// Two finished workouts on the same day, the second with warm-ups, a note of its plan and stretches, and one the day before.
const seed = async page => {
  const at = (d, h) => +new Date(2026, 5, d, h), set = (s, t, more = {}) => ({ p: 'h', s, ex: 'x-goblet-squat', n: 'Goblet squat', w: 10, r: 10, u: 'kg', t, ...more });
  await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, {
    collections: { h: { name: 'Home', items: ['x-goblet-squat', 'x-push-up', 'x-plank'], at: 2, seen: 99, kit: { u: 'kg', w: { dumbbell: [5, 10, 15] }, has: [], mid: 1 } } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90 } },
    workouts: { w1: { p: 'h', n: 'Home', at: at(3, 18), end: at(3, 19) }, w2: { p: 'h', n: 'Home', at: at(4, 9), end: at(4, 10) }, w3: { p: 'h', n: 'Home', at: at(4, 18), end: at(4, 19), plan: { title: 'Easy mat', list: [{ ex: 'x-goblet-squat', sets: 2 }], areas: ['Legs'], start: [{ ex: 'x-goblet-squat', sets: 2 }], log: [], swaps: [], added: [], skip: [], limit: 20, mat: 1, ends: ['st-calf'] } } },
    'day.2026-06-03': { a: set('w1', at(3, 18)) }, 'day.2026-06-04': { b: set('w2', at(4, 9)), c: set('w3', at(4, 18), { wu: 1, w: 5 }), d: set('w3', at(4, 18) + 6e4, { w: 15 }), e: set('w3', at(4, 18) + 12e4, { w: 15 }) },
    stretches: { r1: { at: at(4, 19), end: at(4, 19) + 8e4, what: 'After a workout', list: ['st-calf'], t: 80, s: 'w3' }, r2: { at: at(2, 19), end: at(2, 19) + 8e4, what: 'Legs', list: ['st-calf'], t: 80 } } });
  await page.reload();
};
const state = page => page.evaluate(() => JSON.stringify([backupText().replace(/"saved":"[^"]*"/, ''), awardsNow().pts ?? awardsNow().points, groups().length]));
const ids = page => page.evaluate(() => groups().map(g => g.id));

test('the bin deletes only that workout with everything saved with it, and Undo puts it all back', async ({ page }) => {
  await seed(page); await tap(page, '#t-history'); await expect(page.locator('.day')).toHaveCount(4); const before = await state(page);
  await tap(page, '#dw-w3'); await expect(page.locator('dialog h2')).toHaveText('Delete this workout?'); await expect(page.locator('dialog')).toContainText('and its stretches'); await page.evaluate(() => A.close()); expect(await state(page)).toBe(before);
  await tap(page, '#dw-w3'); await tap(page, 'dialog [data-a=delworkout]'); await expect(page.locator('.day')).toHaveCount(3); expect(await ids(page)).toEqual(['w2', 'w1']);
  expect(await page.evaluate(() => [Object.keys(all('stretches')), Object.keys(all('workouts')), Object.keys(setsOf('2026-06-04')), best(setsByDay('x-goblet-squat').flatMap(([, l]) => l)).w])).toEqual([['r2'], ['w1', 'w2'], ['b'], 10]);
  await expect(page.locator('#toast')).toContainText('Workout deleted'); await tap(page, '#toast button'); await expect(page.locator('.day')).toHaveCount(4); expect(JSON.parse(await state(page)).slice(1)).toEqual(JSON.parse(before).slice(1));
  expect(await page.evaluate(() => [Object.keys(all('stretches')).sort(), all('workouts').w3.plan.title, setsOf('2026-06-04').c.wu, Object.keys(setsOf('2026-06-04')).sort()])).toEqual([['r1', 'r2'], 'Easy mat', 1, ['b', 'c', 'd', 'e']]);
  await page.reload(); await page.evaluate(() => go('history')); await expect(page.locator('.day')).toHaveCount(4);
});

test('deleting from a workout’s own page goes back to History, and it stays gone', async ({ page }) => {
  await seed(page); await tap(page, '#t-history'); await tap(page, '#w-w1'); await tap(page, '#delwork'); await tap(page, 'dialog [data-a=delworkout]');
  await expect(page.locator('h1')).toHaveText('History'); await expect(page.locator('#w-w1')).toHaveCount(0); await page.clock.runFor(8000); await page.reload(); expect(await ids(page)).toEqual(['w3', 'w2']);
});

test('deleting the workout you are in ends it, and Undo never lands on top of a new one', async ({ page }) => {
  await seed(page);
  await page.evaluate(() => { putWorkout('live1', { p: 'h', n: 'Home', at: Date.now() }); addSet('x-push-up', 10, 0); go('history'); }); const id = await page.evaluate(() => cur()?.id); expect(id).toBe('live1');
  await tap(page, '#dw-live1'); await expect(page.locator('dialog')).toContainText('so it will end'); await tap(page, 'dialog [data-a=delworkout]'); expect(await page.evaluate(() => !!cur())).toBe(false);
  await tap(page, '#toast button'); expect(await page.evaluate(() => cur().id)).toBe('live1');
  await tap(page, '#dw-live1'); await tap(page, 'dialog [data-a=delworkout]'); await page.evaluate(() => putWorkout('live2', { p: 'h', n: 'Home', at: Date.now() })); await tap(page, '#toast button'); expect(await page.evaluate(() => [cur().id, 'live1' in all('workouts')])).toEqual(['live2', false]);
});
