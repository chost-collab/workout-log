// QA checks on Awards. The sums are worked out here a second way, from made-up workouts.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
// Friday 26 June 2026
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 26, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
// n workouts, two days apart, each with four sets of rope climb (their own exercise) and bench press.
const seed = async (page, n) => {
  await page.evaluate(n => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {};
    s('collections', { g: { name: 'Gym', items: ['x-bench-press', 'x-leg-press', 'u-rope'], at: 1, seen: 99 } }); s('exercises', { 'u-rope': { name: 'Rope climb', body: 1, kit: '', inc: 2.5 } }); s('prefs', { main: { unit: 'kg', place: 'g' } });
    for (let i = n; i > 0; i--) { const at = +new Date(2026, 5, 26 - 2 * i, 17), D = {}; ['u-rope', 'x-bench-press'].forEach((ex, j) => { for (let q = 0; q < 4; q++) D[`s${i}-${j}${q}`] = { p: 'g', s: 'w' + i, ex, n: ex, w: j ? 60 : 0, r: 10, u: 'kg', t: at + (j * 4 + q) * 6e4 }; }); W['w' + i] = { p: 'g', n: 'Gym', at, end: at + 27e5 }; s('day.' + dayId(new Date(at)), D); }
    s('workouts', W);
  }, n);
  await page.reload();
};

test('points, totals and bests agree with sums done another way, and what a workout gave never changes later', async ({ page }) => {
  const bad = await page.evaluate(() => {
    let sd = 5; const R = (a, b) => { sd = sd * 16807 % 2147483647; return a + sd % (b - a + 1); }, bad = [], ids = LIB.map(x => x.id), copy = l => l.map(d => ({ ...d }));
    for (let run = 0; run < 25; run++) {
      const pool = Array.from({ length: R(3, 12) }, () => ids[R(0, ids.length - 1)]), days = []; let t = +new Date(2026, 0, R(1, 28), R(0, 23));
      for (let i = R(4, 45); i; i--) { t += [2, 24, 26, 48, 72, 120, 400][R(0, 6)] * 36e5; if (t > Date.now()) break; days.push({ t, day: dayId(new Date(t)), p: 'ab'[R(0, 1)], mins: R(0, 90), sets: Array.from({ length: R(1, 12) }, () => ({ id: pool[R(0, pool.length - 1)], w: [0, 10, 20, 42.5][R(0, 3)], r: [1, 8, 10, 12, 60][R(0, 4)] })) }); }
      const full = copy(days), a = awards(full, Date.now()), all = days.flatMap(d => d.sets), add = (l, f) => l.reduce((x, y) => x + f(y), 0), same = (k, x, y) => { if (Math.abs(x - y) > 1e-6) bad.push([run, k, x, y]); };
      same('points', a.points, add(a.log, q => q.pts)); same('once', new Set(a.got.map(b => [b.ex || b.g, b.k, b.i].join())).size, a.got.length); same('sets', a.n.sets, all.length); same('lifted', a.n.lifted, add(all, s => setKg(s))); same('reps', a.n.reps, add(all, s => holds(s.id) ? 0 : s.r)); same('tried', a.n.tried, new Set(all.map(s => s.id)).size); same('months', a.n.months, new Set(days.map(d => d.day.slice(0, 7))).size);
      days.forEach((d, i) => { if (newBests(d.sets, days.slice(0, i)).map(q => q.id).sort().join() !== [...full[i].bests].sort().join()) bad.push([run, 'bests', i]); });
      const half = Math.ceil(days.length / 2), then = awards(copy(days.slice(0, half)), days[half - 1].t + 6e4); then.log.forEach((q, i) => same('moved', q.pts, a.log[i].pts));
    }
    return bad;
  });
  expect(bad).toEqual([]);
});

test('no challenge asks for a best on an exercise that has been deleted', async ({ page }) => {
  await seed(page, 14); const asks = () => page.evaluate(() => [0, 1, 2, 3].map(i => { setPref({ swaps: { [awardsNow().week.key]: [0, 0, i] } }); return chText(awardsNow().week.list[2]); }).join());
  expect(await asks()).toContain('Rope climb'); await page.evaluate(() => put('exercises', 'u-rope', null)); expect(await asks()).not.toMatch(/rope/i); expect(await asks()).toContain('Bench press');
});

test('Back on the page after Finish goes to the start screen, not out of the app', async ({ page }) => {
  await seed(page, 3); await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 70); noMoment(); }); await tap(page, '#finish'); await tap(page, '#done'); await expect(page.locator('.earn')).toBeVisible();
  await page.goBack(); await page.clock.runFor(1200); await expect(page.locator('#first')).toBeVisible({ timeout: 2000 }); await expect(page.locator('.earn')).toHaveCount(0);
});

test('restoring an older backup keeps this week’s swaps, and a new phone gets them', async ({ page }) => {
  await seed(page, 14); const key = await page.evaluate(() => awardsNow().week.key), restoreIt = t => page.evaluate(t => { restore(readBackup(t)); return all('prefs').main.swaps; }, t);
  const old = await page.evaluate(() => { setPref({ swaps: { '2026-06-01': [1, 0, 0] } }); return backupText(); }), now = await page.evaluate(k => { setPref({ swaps: { '2026-06-01': [1, 0, 0], [k]: [0, 0, 2] } }); return backupText(); }, key);
  expect(await restoreIt(old)).toEqual({ '2026-06-01': [1, 0, 0], [key]: [0, 0, 2] });
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('workoutlog.')) localStorage.removeItem(k); }); await page.reload(); expect((await restoreIt(now))[key]).toEqual([0, 0, 2]);
});

test('a workout that ends by itself still counts', async ({ page }) => {
  await seed(page, 9); await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 70); noMoment(); }); await page.clock.fastForward(5 * 36e5); await page.reload();
  expect(await page.evaluate(() => { const l = awardsNow().log; return [l.length, l.at(-1).sets, l.at(-1).pts > 0]; })).toEqual([10, 1, true]);
});
