// QA: reps left out by easing never count against someone later, in the same workout or weeks on.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const DB = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], HOME = ['overhead-press', 'dumbbell-bench-press', 'incline-dumbbell-press', 'biceps-curl', 'hammer-curl', 'goblet-squat', 'push-up', 'diamond-push-up', 'plank'];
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

const OLD = [['overhead-press', 5, 12, 10], ['dumbbell-bench-press', 5, 18, 10], ['goblet-squat', 5, 20, 10], ['biceps-curl', 5, 10, 12]];
const begun = (page, ids = ['x-overhead-press', BENCH, 'x-goblet-squat']) => page.evaluate(ids => { const l = ids.map(i => planItem(i, 3)); begin(here(), { areas: ['Chest'], limit: 0, list: l, start: l, swaps: [], log: [] }); show(); }, ids);
const say = (page, id, ...sets) => page.evaluate(([id, sets]) => { for (const [r, w] of sets) { addSet(id, r, w); noMoment(); } render(); }, [id, sets]);
const at = (page, id) => page.evaluate(id => { const q = going().list.find(q => q.ex === id); return [q.w, q.aim, q.eased || 0, q.sets]; }, id);

test('three weeks away: eased sets are judged as the full ones they stood for', async ({ page }) => {
  const after = async full => {
    await seed(page, OLD); await begun(page, ['x-overhead-press', BENCH]); await say(page, 'x-overhead-press', [6, 12], [6, 12], [6, 12]); const [w, aim, by] = await at(page, BENCH); expect(by).toBeGreaterThan(0);
    await say(page, BENCH, ...Array(3).fill([full ? aim + by - 1 : aim, w])); await page.evaluate(() => A.finish()); await page.clock.runFor(1200); await page.clock.setFixedTime(new Date(2026, 6, 3, 18)); const q = await item(page, BENCH); await page.clock.setFixedTime(new Date(2026, 5, 5, 18)); return [q.w, q.aim, q.why];
  };
  const eased = await after(0), full = await after(1); expect(eased[2]).toBe('rusty'); expect(eased).toEqual(full);
});

test('swapping an eased exercise away and back keeps it eased', async ({ page }) => {
  await seed(page, [...OLD, ['incline-dumbbell-press', 5, 16, 10]]); await begun(page, ['x-overhead-press', BENCH]); await say(page, 'x-overhead-press', [7, 12], [6, 12], [6, 12]); const was = await at(page, BENCH); await say(page, BENCH, [7, 18]); const mid = await at(page, BENCH);
  const swap = async (a, b) => { await page.evaluate(([from, id]) => A.swapto({ from, id }), [a, b]); await page.clock.runFor(900); };
  await swap(BENCH, 'x-incline-dumbbell-press'); expect((await at(page, 'x-incline-dumbbell-press'))[2]).toBeGreaterThan(0); await swap('x-incline-dumbbell-press', BENCH);
  const back = await at(page, BENCH); expect(back.slice(0, 3)).toEqual([mid[0], mid[1], was[2]]);
});
