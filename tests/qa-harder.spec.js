// QA: the harder exercise offered is a real step up, and a break or one bad set doesn't throw away the climb.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
const INC = 'x-incline-dumbbell-press', FLY = 'x-incline-fly';
// done: [exercise, weight, ...reps], all in one workout three days ago
const seed = async (page, done, { ago = 3, items = [INC, 'x-floor-fly', FLY, 'x-overhead-press', 'x-push-up', 'x-goblet-squat'], w = [4, 8, 12, 16] } = {}) => {
  await page.evaluate(([done, items, w, ago]) => {
    const put = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), at = Date.now() - ago * 864e5, day = {}; let n = 0;
    for (const [ex, kg, ...reps] of done) for (const r of reps) day['s' + n] = { p: 'h', s: 'w', ex, n: '', w: kg, r, u: 'kg', t: at + n++ * 1000 };
    put('collections', { h: { name: 'Home', items, kit: { u: 'kg', w: { dumbbell: w }, has: ['bench', 'bench-flat', 'bench-mid'], mid: 1 }, at: 2, seen: 99 } }); put('prefs', { main: { unit: 'kg', place: 'h', rest: 90 } }); put('workouts', { w: { p: 'h', n: 'Home', at, end: at + 18e5 } }); put('day.' + dayId(new Date(at)), day);
  }, [done, items, w, ago]); await page.reload();
};
const next = (page, id, sets = 3, keep) => page.evaluate(([id, sets, keep]) => { const q = planItem(id, sets, keep); return [q.w, q.sets, q.aim, q.why]; }, [id, sets, keep]);
const list = (page, ...ids) => page.evaluate(ids => { go(''); S.plan = { p: 'h', areas: ['Chest'], limit: 0, bench: '', missed: [], none: [], swaps: [], pairs: [], list: ids.map(i => planItem(i, 3)), start: [] }; go('plan/list'); }, ids);

const step = (page, id, bench = '') => page.evaluate(([id, bench]) => harder(id, { list: [{ ex: id }], bench }), [id, bench]);

test('every next step is a real exercise, never leads back round, and the odd ones are gone', async ({ page }) => {
  expect(await page.evaluate(() => { const bad = []; for (const [k, l] of Object.entries(NEXT)) { for (const n of [k, ...l]) if (!KNOWN.some(x => bare(x.id) === n)) bad.push(n); const seen = new Set(), go = n => { if (seen.has(n)) return; seen.add(n); for (const o of NEXT[n] || []) go(o); }; for (const n of l) go(n); if (seen.has(k)) bad.push('round ' + k); } return bad; })).toEqual([]);
  const items = ['glute-bridge', 'single-leg-glute-bridge', 'donkey-kick', 'burpee', 'pike-push-up', 'plank-shoulder-tap', 'dead-bug', 'overhead-press', 'upright-row', 'lateral-raise', 'dumbbell-shrug', 'wide-elbow-row', 'calf-raise', 'single-leg-calf-raise'].map(i => 'x-' + i); await seed(page, [], { items });
  const got = {}; for (const i of ['glute-bridge', 'donkey-kick', 'burpee', 'plank-shoulder-tap', 'overhead-press', 'dumbbell-shrug', 'calf-raise']) got[i] = (await step(page, 'x-' + i)).slice(2);
  expect(got).toEqual({ 'glute-bridge': 'single-leg-glute-bridge', 'donkey-kick': 'single-leg-glute-bridge', burpee: '', 'plank-shoulder-tap': '', 'overhead-press': 'lateral-raise', 'dumbbell-shrug': '', 'calf-raise': 'single-leg-calf-raise' });
});

test('after weeks away the climb goes back a little, not to the start', async ({ page }) => {
  const at = async (ago, id, w, ...r) => { await seed(page, [[id, w, ...r]], { ago }); return next(page, id); };
  const four = await at(28, INC, 16, 20, 20, 20, 20); expect([four[0], four[3]]).toEqual([16, 'rusty']); expect(four[2]).toBeGreaterThanOrEqual(16); expect(four[2]).toBeLessThan(20);
  const long = await at(120, INC, 16, 20, 20, 20, 20); expect(long[2]).toBeGreaterThanOrEqual(8); expect(long[2]).toBeLessThan(four[2]); const push = await at(28, 'x-push-up', 0, 20, 20, 20, 20); expect(push[3]).toBe('rusty'); expect(push[2]).toBeGreaterThanOrEqual(17);
  // In the workout the next set follows what was done, past the usual range.
  await seed(page, [[INC, 16, 20, 20, 20, 20]], { ago: 28 }); await list(page, INC); await tap(page, '#startplan'); await page.evaluate(id => { addSet(id, 17, 16); noMoment(); render(); }, INC); await expect(page.locator('#b-' + INC + ' .aim')).toHaveText('Try 16 kg × 17');
});

test('one bad set at the end does not undo the climb, and a bad day does', async ({ page }) => {
  await seed(page, [[INC, 16, 20, 20, 20, 7]]); expect(await next(page, INC)).toEqual([16, 3, 16, 'climb']);
  await seed(page, [[INC, 16, 12, 10, 9, 8]]); expect(await next(page, INC)).toEqual([16, 3, 9, 'more']);
});

test('an eased climb done as asked asks for the same full target next time', async ({ page }) => {
  await seed(page, [[INC, 16, 14, 14, 14, 14], ['x-overhead-press', 12, 10, 10, 10]]); await list(page, 'x-overhead-press', INC); await tap(page, '#startplan');
  const q = await page.evaluate(id => { for (let i = 0; i < 3; i++) { addSet('x-overhead-press', 5, 12); noMoment(); } return going().list.find(q => q.ex === id); }, INC); expect(q.eased).toBeGreaterThan(0); expect(q.goal).toBe(16);
  await page.evaluate(([id, r]) => { for (let i = 0; i < 4; i++) { addSet(id, r, 16); noMoment(); } A.finish(); }, [INC, q.aim]); await page.clock.runFor(1200); expect((await next(page, INC)).slice(2)).toEqual([16, 'climb']);
});

test('a hold gets no extra set when there is no time for one', async ({ page }) => {
  await seed(page, [['x-plank', 0, 60, 60, 60]], { items: ['x-plank'] }); expect(await next(page, 'x-plank')).toEqual([0, 4, 60, 'set']); expect(await next(page, 'x-plank', 3, true)).toEqual([0, 3, 60, 'more']);
});
