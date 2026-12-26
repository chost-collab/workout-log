// QA checks on until failure: medals that go by the right kind of lift, sets edited in a plan, and what comes next. Made-up places and workouts.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const at = +new Date(2026, 5, 3, 18, 0), set = (ex, w, r, i, more) => ({ p: 'h', s: 'w1', ex: 'x-' + ex, n: ex, w, r, u: 'kg', t: at + i * 6e4, ...more });
const seed = async (page, kit, sets, items) => { const ids = await page.evaluate(l => l.map(i => LIB.find(x => bare(x.id) === i).id), items); await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, {
  collections: { h: { name: 'Home', items: ids, at: 1, seen: 99, ...(kit ? { kit: { u: 'kg', has: ['bench', 'bench-flat'], ...kit } } : {}) } }, prefs: { main: { unit: 'kg', place: 'h', rest: 90, fail: 1 } }, workouts: { w1: { p: 'h', n: 'Home', at, end: at + 36e5 } }, 'day.2026-06-03': Object.fromEntries(sets.map((s, i) => ['o' + i, s])) }); await page.reload(); };
const goals = (page, id, w) => page.evaluate(([id, w]) => targets(LIB.find(x => bare(x.id) === id).id, w, { sex: 0, kg: 80, age: 35 })?.n ?? null, [id, w]);
const plan = (page, ...ids) => page.evaluate(ids => { S.plan = { p: 'h', areas: ['Arms'], limit: 0, swaps: [], pairs: [], list: ids.map(i => planItem('x-' + i, 3)) }; go('plan/list'); }, ids);

test('a trap bar or a sled is not judged as one dumbbell', async ({ page }) => {
  await seed(page, null, [set('push-up', 0, 10, 0)], ['trap-bar-deadlift', 'sled-push', 'hack-squat-machine', 'push-up']);
  for (const id of ['trap-bar-deadlift', 'sled-push']) expect(await goals(page, id, 80)).toBe(null); // a beginner's weight there would be a Neon medal
  expect(await goals(page, 'hack-squat-machine', 80)).not.toBe(null);
});

test('an overhead press with a barbell is not judged as one dumbbell', async ({ page }) => {
  await seed(page, { w: { barbell: [20, 40, 60], dumbbell: [10, 20] } }, [set('push-up', 0, 10, 0)], ['overhead-press', 'romanian-deadlift', 'push-up']);
  for (const id of ['overhead-press', 'romanian-deadlift']) { expect(await goals(page, id, 40)).toBe(null); expect(await goals(page, id, 10)).not.toBe(null); }
});

test('Pick another is only there when there is another', async ({ page }) => {
  await seed(page, { w: { dumbbell: [5, 10] } }, [set('biceps-curl', 10, 10, 0), set('push-up', 0, 10, 1)], ['biceps-curl', 'push-up', 'lateral-raise']);
  await plan(page, 'biceps-curl', 'lateral-raise'); await expect(page.locator('#failnot')).toBeVisible(); await expect(page.locator('#failagain')).toHaveCount(0);
  await plan(page, 'biceps-curl', 'push-up'); await expect(page.locator('#failagain')).toBeVisible();
});

test('next time goes by the normal sets, as if the failure sets were not there', async ({ page }) => {
  await seed(page, { w: { dumbbell: [5, 10, 16] } }, [set('push-up', 0, 10, 0)], ['push-up', 'biceps-curl', 'plank']);
  const bad = await page.evaluate(at => { const out = []; for (const [ex, w, r] of [['x-push-up', 0, 4], ['x-push-up', 0, 11], ['x-push-up', 0, 15], ['x-biceps-curl', 10, 6], ['x-biceps-curl', 10, 14], ['x-biceps-curl', 10, 18], ['x-plank', 0, 40], ['x-plank', 0, 60]]) for (const n of [1, 2, 3]) {
    const s = i => ({ p: 'h', s: 'w1', ex, n: ex, w, r, u: 'kg', t: at + i * 6e4 }), go = more => { db.days = { '2026-06-03': Object.fromEntries([...Array.from({ length: n }, (_, i) => s(i)), ...more].map((q, i) => ['q' + i, q])) }; LAST = GROUPS = null; return JSON.stringify([planItem(ex, 3), base(ex).r]); };
    const without = go([]), withMax = go([{ ...s(n), r: r * 2, f: 1, m: 4 }]); if (without !== withMax) out.push([ex, r, n, without, withMax]); } return out; }, at); expect(bad).toEqual([]);
});

test('someone whose only sets are failure sets of 4 push-ups is never asked for a jump', async ({ page }) => {
  await seed(page, { w: {} }, [0, 1, 2].map(i => set('push-up', 0, 4, i, { f: 1 })), ['push-up']);
  expect(await page.evaluate(() => { const q = planItem('x-push-up', 3); return [q.aim, q.sets]; })).toEqual([4, 3]);
});
