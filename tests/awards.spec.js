// Awards: points, levels, badges, mastery and challenges.
const { test, expect } = require('@playwright/test');
const { toPlace } = require('./places');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
// Friday 5 June 2026
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));
const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(900); await page.evaluate(() => { guard = null; }); };
// Works out awards for [[year, month, day, hour, sets, more]], where sets are [exercise, weight, reps].
const run = (page, days, now = [2026, 5, 5, 18], swaps = {}) => page.evaluate(([days, now, swaps]) => {
  const a = awards(days.map(([y, m, d, h, l, more]) => ({ t: +new Date(y, m, d, h), day: dayId(new Date(y, m, d)), p: 'g', mins: 45, sets: l.map(([e, w, r]) => ({ id: 'x-' + e, w, r })), ...more })), +new Date(...now), swaps);
  return { points: a.points, n: a.n, level: a.level.n, got: a.got.map(b => [b.ex?.slice(2) || b.g, b.k, b.n || 0].join(' ')), X: a.X, week: a.week.list.map(({ options, ...c }) => c), all: !!a.week.all, month: a.month.c, done: a.done.length, log: a.log, base: a.log.map(q => q.pts - total(a.got.filter(b => b.t === q.t), b => b.pts)), ranks: a.ranks };
}, [days, now, swaps]);
const three = (e, w, r) => [[e, w, r], [e, w, r], [e, w, r]];
const seed = (page, n) => page.evaluate(n => {
  const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {};
  s('collections', { g: { name: 'Gym', items: ['x-bench-press', 'x-leg-press', 'x-plank'], at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g' } });
  for (let i = n; i > 0; i--) { const d = new Date(2026, 5, 5 - 2 * i, 17), t = +d; W['w' + i] = { p: 'g', n: 'Gym', at: t, end: t + 18e5 }; s('day.' + d.toLocaleDateString('sv'), { ['s' + i]: { p: 'g', s: 'w' + i, ex: 'x-bench-press', n: 'Bench press', w: 100, r: 10, u: 'kg', t: t + 6e4 } }); }
  s('workouts', W);
}, n).then(() => page.reload());

test('a first workout: points add up, and every badge is given once', async ({ page }) => {
  const a = await run(page, [[2026, 5, 3, 18, three('bench-press', 40, 10)]]);
  expect(a.got).toEqual(expect.arrayContaining(['totals workouts 1', 'totals lifted 1000', 'totals one 1000', 'habits months 1', 'bench-press done 1', 'things duck 0', 'things car 0', 'surprises tens 0'])); expect(new Set(a.got).size).toBe(a.got.length);
  expect(a.points).toBe(a.log[0].pts); expect(a.n['k-barbell']).toBe(3); expect(a.n['k-bench']).toBe(3); expect(a.n['m-chest']).toBe(3); expect(a.ranks).toEqual([{ id: 'x-bench-press', rank: 0, t: expect.any(Number) }]);
});

test('levels start at 1 and each takes 100 points more than the last', async ({ page }) => {
  expect(await page.evaluate(() => [0, 299, 300, 699, 700, 1200].map(p => levelAt(p).n))).toEqual([1, 1, 2, 2, 3, 4]);
});

test('getting stronger, less help and longer holds each count', async ({ page }) => {
  const a = await run(page, [[2026, 5, 1, 18, [['bench-press', 40, 10], ['assisted-pull-up', 40, 8], ['plank', 0, 30]]], [2026, 5, 3, 18, [['bench-press', 50, 10], ['assisted-pull-up', 30, 8], ['plank', 0, 60]]]]);
  expect(a.X['x-bench-press'].up).toBe(25); expect(a.X['x-assisted-pull-up'].less).toBe(25); expect(a.X['x-plank'].up).toBe(100); expect(a.X['x-plank'].reps).toBe(0); expect(a.n.bests).toBe(3);
  expect(a.got).toEqual(expect.arrayContaining(['bench-press up 25', 'assisted-pull-up less 25', 'plank up 100', 'plank secs 60', 'surprises hat 0', 'surprises minute 0'])); expect(a.got).not.toContain('bench-press up 50');
});

test('adding weight to a body weight move starts it afresh, and is not a best', async ({ page }) => {
  const a = await run(page, [[2026, 5, 1, 18, [['push-up', 0, 20]]], [2026, 5, 3, 18, [['push-up', 10, 8]]]]); expect(a.n.bests).toBe(0); expect(a.X['x-push-up'].up).toBe(0);
});

test('points for sets stop at 30 a day, also over two workouts', async ({ page }) => {
  const many = Array.from({ length: 25 }, () => ['leg-press', 0, 1]), a = await run(page, [[2026, 5, 2, 9, many], [2026, 5, 2, 18, many]]), b = await run(page, [[2026, 5, 2, 9, many], [2026, 5, 2, 18, many.slice(0, 5)]]);
  expect(a.base[1]).toBe(b.base[1]); expect(b.base[1]).toBeGreaterThanOrEqual(25);
});

test('weeks in a row: a missed week ends it, New Year and the clock change do not', async ({ page }) => {
  const at = async (l, now) => { const a = await run(page, l.map(d => [...d, 18, [['leg-press', 50, 5]]]), now); return [a.got.includes('habits weeks 4'), a.n.weeks]; };
  expect(await at([[2026, 4, 14], [2026, 4, 21], [2026, 4, 28], [2026, 5, 4]])).toEqual([true, 4]); expect(await at([[2026, 4, 7], [2026, 4, 21], [2026, 4, 28], [2026, 5, 4]])).toEqual([false, 3]); expect(await at([[2026, 4, 7], [2026, 4, 14]])).toEqual([false, 0]);
  expect(await at([[2026, 2, 18], [2026, 2, 25], [2026, 3, 1], [2026, 3, 8]], [2026, 3, 9, 12])).toEqual([true, 4]); expect(await at([[2026, 11, 14], [2026, 11, 21], [2026, 11, 31], [2027, 0, 5]], [2027, 0, 6, 12])).toEqual([true, 4]);
});

test('surprises go by the date, the time and the gap', async ({ page }) => {
  const s = [['leg-press', 50, 5]], a = await run(page, [[2025, 11, 25, 6, s], [2026, 0, 1, 22, s], [2026, 1, 13, 12, s]], [2026, 1, 14, 12]); expect(a.got.filter(b => b.startsWith('surprises')).sort()).toEqual(['surprises back 0', 'surprises early 0', 'surprises late 0', 'surprises newyear 0', 'surprises unlucky 0', 'surprises xmas 0']);
});

test('challenges are set from the weeks before, stay put, and pay once', async ({ page }) => {
  const w = d => [2026, 4, d, 18, [...three('bench-press', 40, 10), ...three('leg-press', 80, 10)]], past = [w(18), w(20), w(22), w(25), w(27), w(29)];
  const before = await run(page, past); for (const c of before.week) expect(c.at).toBe(0);
  const now = await run(page, [...past, [2026, 5, 2, 18, [['bench-press', 60, 10], ['leg-press', 100, 10], ['biceps-curl', 10, 10]]]]); const plain = l => l.map(({ at, t, ...c }) => c); expect(plain(now.week)).toEqual(plain(before.week));
  const fit = before.week[0]; expect({ days: 3, sets: 20, mins: 140 }[fit.k]).toBe(fit.n); expect(['Chest', 'Legs']).toContain(before.week[1].area);
  expect(before.month.k).toBe('kg'); expect(before.month.n).toBeGreaterThan(19440); expect(before.month.n).toBeLessThan(19440 * 1.3);
});

test('a challenge can be swapped, the swap is kept in a backup, and a done one can’t be swapped', async ({ page }) => {
  await seed(page, 9); await tap(page, '#t-awards'); await tap(page, '#aw-challenges'); const first = page.locator('#wk .ch1').nth(2); const was = await first.innerText();
  await tap(page, '#sw-2'); expect(await first.innerText()).not.toBe(was);
  await tap(page, '#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]), text = require('fs').readFileSync(await d.path(), 'utf8');
  expect(await page.evaluate(t => readBackup(t).prefs.main.swaps, text)).toEqual({ '2026-06-01': [0, 0, 1] });
  expect(await page.evaluate(t => { const o = JSON.parse(t); o.prefs.main.swaps = { x: [1, 1, 1], '2026-06-01': [0, 'a', 0], '2026-05-25': [0, 2, 0] }; return readBackup(JSON.stringify(o)).prefs.main.swaps; }, text)).toEqual({ '2026-05-25': [0, 2, 0] });
  await page.reload(); await tap(page, '#t-awards'); await tap(page, '#aw-challenges'); expect(await first.innerText()).not.toBe(was);
  for (const c of await page.locator('#wk .ch1.ok').all()) await expect(c.locator('button')).toHaveCount(0);
});

test('finishing shows what was earned, once, and Reopen still works', async ({ page }) => {
  await seed(page, 9); await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 110); noMoment(); }); await tap(page, '#finish'); await tap(page, '#done');
  await expect(page.locator('.earn h1')).toHaveText(/^\+\d+ points$/); await expect(page.locator('#enew')).toContainText('10 workouts'); await expect(page.locator('.tabs')).toBeHidden(); const pts = await page.locator('.earn h1').innerText();
  await page.press('#edone', 'Enter'); await expect(page.locator('#first')).toBeVisible(); await tap(page, '#reopen'); await tap(page, '#finish'); await tap(page, '#done'); await expect(page.locator('.earn h1')).toHaveText(pts);
  await tap(page, '#toaw'); await expect(page.locator('h1')).toHaveText('Awards'); await tap(page, '#t-home'); await expect(page.locator('#first')).toBeVisible();
});

test('every page opens without sideways scrolling, for a new app and a used one', async ({ page }) => {
  for (const n of [0, 12]) { await seed(page, n); for (const h of ['awards', 'awards/exercises', 'awards/x/x-bench-press', 'awards/x/x-plank', 'awards/x/x-assisted-pull-up', 'awards/kit/machine', 'awards/kit/body', 'awards/totals', 'awards/muscles', 'awards/habits', 'awards/bests', 'awards/things', 'awards/surprises', 'awards/nonsense', 'awards/x/nope']) {
    await page.evaluate(h => go(h), h); await expect(page.locator('h1').first()).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0); await expect(page.locator('main')).not.toContainText(/undefined|NaN/); } }
});

test('your own exercises can be mastered, and badges follow what is there', async ({ page }) => {
  await seed(page, 10); expect(await page.evaluate(() => awardsNow().got.filter(b => b.k === 'workouts').length)).toBe(3);
  await page.evaluate(() => { const g = groups().at(-1); for (const s of g.sets) putSet(s.d, s.id, null); }); expect(await page.evaluate(() => awardsNow().got.filter(b => b.k === 'workouts').length)).toBe(2);
  await page.evaluate(() => { put('exercises', 'u-rope', { name: 'Rope climb', body: 1, kit: '', inc: 2.5 }); go('awards/exercises'); }); await tap(page, '#al-u-rope'); await expect(page.locator('h1')).toHaveText('Rope climb');
});

test('each exercise belongs to equipment, and 400 workouts are worked out quickly', async ({ page }) => {
  expect(await page.evaluate(() => LIB.filter(x => !kitsOf(x.id).length || kitsOf(x.id).some(k => !KITS.some(q => q[0] === k))).map(x => x.id))).toEqual([]);
  const l = ['bench-press', 'push-up', 'biceps-curl', 'leg-press', 'lat-pulldown'].flatMap(e => [8, 9, 10].map(r => [e, 40, r])), days = Array.from({ length: 400 }, (_, i) => [2025, 3, 20 + i, 12, l]); const t = Date.now(); await run(page, days); expect(Date.now() - t).toBeLessThan(1500);
});

test('a first go with no reps, the last day of a month, and an exercise moved to another area', async ({ page }) => {
  const a = await run(page, [[2026, 5, 1, 18, [['push-up', 0, 0]]], [2026, 5, 2, 18, [['push-up', 0, 10]]], [2026, 5, 3, 18, [['push-up', 0, 12]]]]); expect(a.X['x-push-up'].up).toBe(20);
  expect((await run(page, [], [2026, 4, 31, 12])).month).toMatchObject({ k: 'days', n: 1 });
  await seed(page, 3); expect(await page.evaluate(() => { const before = awardsNow(); put('exercises', 'x-bench-press', { part: 'Arms' }); return before !== awardsNow() && awardsNow() === awardsNow(); })).toBe(true);
});

test('the page after Finish: Done, Awards, Back and a reload all lead somewhere sensible', async ({ page }) => {
  const end = async () => { await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 60); noMoment(); }); await tap(page, '#finish'); await tap(page, '#done'); await expect(page.locator('.earn')).toBeVisible(); };
  await seed(page, 3); await end(); await tap(page, '#edone'); await expect(page.locator('#first')).toBeVisible(); await expect(page.locator('#reopen')).toBeVisible(); expect(await page.evaluate(() => depth())).toBe(0);
  await end(); await tap(page, '#toaw'); await expect(page.locator('h1')).toHaveText('Awards'); await page.goBack(); await page.clock.runFor(1200); await expect(page.locator('#first')).toBeVisible();
  await end(); await page.reload(); await page.clock.runFor(1200); await expect(page.locator('#first')).toBeVisible(); await expect(page.locator('.tabs')).toBeVisible();
});

test('a quick double tap on Done does not open the tab underneath', async ({ page }) => {
  await seed(page, 3); await toPlace(page, 'g'); await tap(page, '#go-g'); await page.evaluate(() => { addSet('x-bench-press', 10, 60); noMoment(); }); await tap(page, '#finish'); await tap(page, '#done');
  const b = await page.locator('#edone').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await page.touchscreen.tap(x, y); await expect(page.locator('.tabs')).toBeVisible(); await page.touchscreen.tap(x, y); await page.clock.runFor(700); await expect(page.locator('#first')).toBeVisible();
});
