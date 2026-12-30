// QA: targets from similar exercises never ask for too much, and say what is true.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const DB = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], HOME = ['overhead-press', 'dumbbell-bench-press', 'incline-dumbbell-press', 'biceps-curl', 'hammer-curl', 'goblet-squat', 'push-up', 'diamond-push-up', 'plank', 'reverse-curl', 'romanian-deadlift', 'single-leg-romanian-deadlift', 'dumbbell-row', 'renegade-row', 'reverse-fly', 'incline-y-raise', 'upright-row', 'lateral-raise'];
// done: [exercise, days ago, weight, reps, place]. Each is a finished workout of three sets.
const seed = async (page, done, { w = { dumbbell: DB }, more = {} } = {}) => {
  await page.evaluate(([done, items, w, more]) => {
    const put = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), full = i => i === 'dumbbell-bench-press' ? 'u-' + i : 'x-' + i, days = {}, workouts = {};
    for (const k of Object.keys(localStorage)) if (/^workoutlog\.(day\.|starts)/.test(k)) localStorage.removeItem(k);
    done.forEach(([ex, ago, kg, r, p = 'h'], n) => { const at = Date.now() - ago * 864e5 + n * 1000, d = dayId(new Date(at)); workouts['w' + n] = { p, n: 'Home', at, end: at + 18e5 }; for (const i of [1, 2, 3]) (days[d] ||= {})['s' + n + i] = { p, s: 'w' + n, ex: full(ex), n: '', w: kg, r, u: 'kg', t: at + i * 1000 }; });
    const all = LIB.map(x => x.id);
    put('collections', { h: { name: 'Home', items: items.map(i => all.find(a => a.slice(2) === i) || full(i)), kit: { u: 'kg', w, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 }, at: 2, seen: 99 }, g: { name: 'Gym', items: ['x-overhead-press'], at: 1, seen: 99 } });
    put('prefs', { main: { unit: 'kg', place: 'h', rest: 90 } }); put('workouts', workouts); for (const d in days) put('day.' + d, days[d]); for (const k in more) put(k, more[k]);
  }, [done, HOME, w, more]); await page.reload();
};
const item = (page, id) => page.evaluate(id => planItem(id, 3), id);
const BENCH = 'u-dumbbell-bench-press';

const most = q => q.w * (1 + q.aim / 30);

test('harder versions start clearly lighter than the exercise they are judged by', async ({ page }) => {
  await seed(page, [['romanian-deadlift', 4, 24, 12], ['dumbbell-row', 4, 24, 10], ['reverse-fly', 4, 10, 12], ['biceps-curl', 4, 14, 12]]);
  for (const [id, kg] of [['single-leg-romanian-deadlift', 18], ['renegade-row', 14], ['incline-y-raise', 4], ['reverse-curl', 12]]) { const q = await item(page, 'x-' + id); expect(q.why, id).toBe('like'); expect(q.w, id).toBeLessThanOrEqual(kg); }
  await seed(page, [['upright-row', 4, 16, 12]]); expect((await item(page, 'x-lateral-raise')).w).toBeLessThanOrEqual(10);
});

test('between far apart weights it asks for fewer reps than the similar exercise, and only when there is room', async ({ page }) => {
  const w = { dumbbell: [2, 4, 10, 15] };
  for (const r of [8, 10, 12]) { await seed(page, [['biceps-curl', 3, 10, r]], { w }); const q = await item(page, 'x-hammer-curl'); expect([q.w, q.aim >= 4 && q.aim <= r - 3]).toEqual([10, true]); expect((await item(page, 'x-reverse-curl')).w).toBe(4); }
  // Too weak for the lightest one here: no made-up target, and the test is offered.
  await seed(page, [['biceps-curl', 3, 2, 10]], { w: { dumbbell: [5, 10] } }); expect(await item(page, 'x-hammer-curl')).toMatchObject({ w: null, why: 'new' });
});

test('a bit easier is never harder than it would be without the break', async ({ page }) => {
  const plain = async (r, more = []) => { await seed(page, [['biceps-curl', 20, 10, r], ...more]); return item(page, 'x-biceps-curl'); };
  for (const r of [7, 9, 12, 15]) { const was = await plain(r); for (const ago of [21, 28, 49]) { await seed(page, [['biceps-curl', ago, 10, r]]); expect(most(await item(page, 'x-biceps-curl'))).toBeLessThanOrEqual(most(was) + .001); } }
  // A similar one that has stayed the same is no reason to go up.
  await seed(page, [['biceps-curl', 49, 10, 7], ['hammer-curl', 50, 12, 10], ['hammer-curl', 3, 12, 10]]); expect(await item(page, 'x-biceps-curl')).toMatchObject({ w: 8, why: 'down' });
});

test('it names the exercise that went up, not one that went down', async ({ page }) => {
  await seed(page, [['biceps-curl', 49, 12, 10], ['reverse-curl', 50, 14, 10], ['hammer-curl', 50, 12, 10], ['reverse-curl', 3, 13, 10], ['hammer-curl', 3, 20, 12]]);
  const q = await item(page, 'x-biceps-curl'); expect(q.f).toBeGreaterThan(1); expect(q.like).toEqual(['x-hammer-curl']);
});

test('done lighter somewhere else since, it still goes by this place', async ({ page }) => {
  await seed(page, [['overhead-press', 60, 16, 12], ['overhead-press', 31, 8, 12, 'g']]); const q = await item(page, 'x-overhead-press');
  expect(q).toMatchObject({ why: 'rusty', days: 30 }); expect(q.w).toBeGreaterThanOrEqual(12); expect(q.aim).toBeGreaterThanOrEqual(8);
});

test('shopping advice still knows the heaviest dumbbell is in use after a break', async ({ page }) => {
  await seed(page, [['biceps-curl', 60, 10, 15]], { w: { dumbbell: [4, 6, 8, 10] } }); expect(await page.evaluate(() => shopFor(here()).map(g => g.key))).toContain('db-12.5');
});
