// QA checks of personal best moments and milestones, in the corners moments.spec.js leaves out.
const { test, expect } = require('@playwright/test');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const tap = async (page, s) => { await page.locator(s).first().tap(); await page.clock.runFor(700); };
// n workouts, one every other day up to two days ago, each with one set of 100 kg x 10.
const seed = async (page, n, items = ['bench-press', 'goblet-squat']) => {
  await page.evaluate(([n, items]) => {
    const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, p2 = n => String(n).padStart(2, '0');
    s('collections', { g: { name: 'Gym', items: items.map(i => 'x-' + i), at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g' } });
    for (let i = n; i > 0; i--) { const d = new Date(2026, 5, 5 - 2 * i, 17), t = +d; W['w' + i] = { p: 'g', n: 'Gym', at: t, end: t + 18e5 }; s(`day.${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, { ['s' + i]: { p: 'g', s: 'w' + i, ex: 'x-bench-press', n: 'Bench press', w: 100, r: 10, u: 'kg', t: t + 6e4 } }); }
    s('workouts', W);
  }, [n, items]);
  await page.reload(); await tap(page, '#go-g'); await tap(page, '#pt-all');
};
const log = async (page, id, r, w) => { await tap(page, '#b-x-' + id); await tap(page, '#op' + r); await tap(page, '#op' + w); };

// Earlier workouts: sets is a list of days, each { ago, l: [[exercise, weight, reps]] }.
const past = (page, days, items, prefs = {}) => page.evaluate(([days, items, prefs]) => {
  const s = (k, v) => localStorage.setItem('workoutlog.' + k, JSON.stringify(v)), W = {}, now = new Date();
  s('collections', { g: { name: 'Gym', items: items.map(i => 'x-' + i), at: 1, seen: 99 } }); s('prefs', { main: { unit: 'kg', place: 'g', ...prefs } });
  days.forEach(({ ago, l }, i) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 12), o = {}; l.forEach(([ex, w, r], j) => { o[`s${i}-${j}`] = { p: 'g', s: 'w' + i, ex: 'x-' + ex, n: ex, w, r, u: 'kg', t: +d + j * 1000 }; }); W['w' + i] = { p: 'g', n: 'Gym', at: +d - 1000, end: +d + 18e5 }; s('day.' + d.toLocaleDateString('sv'), o); });
  s('workouts', W);
}, [days, items, prefs]).then(() => page.reload());
const go = async page => { await tap(page, '#go-g'); await tap(page, '#pt-all'); };
const add = (page, ex, r, w) => page.evaluate(([ex, r, w]) => { noMoment(); addSet('x-' + ex, r, w); }, [ex, r, w]);

test('on the assisted pull-up less help is a best, and more help is not', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['assisted-pull-up', 30, 8]] }], ['assisted-pull-up']); await go(page); const m = page.locator('#moment');
  await add(page, 'assisted-pull-up', 8, 35); await expect(m).toBeHidden(); await add(page, 'assisted-pull-up', 8, 25); await expect(m).toContainText('25 kg × 8'); await expect(m).toContainText('Before: 30 kg × 8');
});

test('body weight moves: more reps is a best, and the first go with a weight is not', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['push-up', 0, 12]] }], ['push-up']); await go(page); const m = page.locator('#moment');
  await add(page, 'push-up', 12, 0); await expect(m).toBeHidden(); await add(page, 'push-up', 13, 0); await expect(m).toContainText('13 reps'); await add(page, 'push-up', 5, 10); await expect(m).toBeHidden();
});

test('finishing, reopening and finishing again keeps one milestone, and the Reopen button can still be reached', async ({ page }) => {
  await past(page, Array.from({ length: 9 }, (_, i) => ({ ago: 2 + i * 2, l: [['push-up', 0, 10]] })), ['push-up', 'dip']); await go(page); await add(page, 'push-up', 9, 0); await tap(page, '#finish'); await expect(page.locator('.mile')).toContainText('10 workouts'); await tap(page, '#done');
  const m = page.locator('#moment'); await expect(m).toContainText('10 workouts'); await tap(page, 'button:text-is("Reopen")'); await tap(page, '#finish'); await tap(page, '#done'); await expect(m).toContainText('10 workouts'); await tap(page, '#momentok');
  await tap(page, '#t-progress'); await expect(page.locator('#miles .got figure').filter({ hasText: '10 workouts' })).toHaveCount(1);
});

test('changing the best set down lets the next one count again, and a set changed in pounds is right', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['bench-press', 50, 10]] }], ['bench-press'], { unit: 'lb' }); await go(page); const m = page.locator('#moment');
  await add(page, 'bench-press', 10, 110); await expect(m).toBeHidden(); await add(page, 'bench-press', 10, 115); await expect(m).toContainText('115 lb × 10');
  await page.evaluate(() => { noMoment(); const s = doneNow().at(-1), { id, d, ...o } = s; changeSet(d || dayId(), id, { ...o, w: 90 }); }); await add(page, 'bench-press', 10, 113); await expect(m).toContainText('113 lb × 10');
});

test('weeks in a row carry on over New Year', async ({ page }) => {
  const r = await page.evaluate(() => { const l = [[2026, 11, 14], [2026, 11, 21], [2026, 11, 31], [2027, 0, 5]].map(a => ({ t: +new Date(...a, 18), lifted: 0 })), m = milestones(l, +new Date(2027, 0, 6)); return [m.got.map(g => g.kind + g.n), m.next.find(q => q.kind === 'weeks').at]; }); expect(r).toEqual([['weeks4'], 4]);
});

test('logging stays quick with 400 workouts', async ({ page }) => {
  const l = ['bench-press', 'push-up', 'biceps-curl', 'leg-press', 'lat-pulldown'].flatMap(e => [0, 1, 2].map(i => [e, 40, 8 + i])); await past(page, Array.from({ length: 400 }, (_, i) => ({ ago: 2 + i, l })), ['bench-press', 'push-up']); await go(page);
  const t = Date.now(); for (let i = 0; i < 5; i++) await add(page, 'bench-press', 10, 60 + i); const each = (Date.now() - t) / 5; expect(each).toBeLessThan(500); await expect(page.locator('#moment')).toContainText('64 kg × 10');
});

test('a best on the last set before What’s next leaves the choices in reach', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['bench-press', 50, 8], ['lat-pulldown', 50, 8]] }], ['bench-press', 'lat-pulldown', 'leg-press']); await page.evaluate(() => { put('plans', 's', { n: 'P', p: 'g', list: [{ ex: 'x-bench-press', sets: 1 }, { ex: 'x-lat-pulldown', sets: 1 }, { ex: 'x-leg-press', sets: 1 }], areas: [], bench: '', pairs: [], at: 1, used: 1 }); render(); });
  await tap(page, '#ss-s'); await add(page, 'bench-press', 12, 60); await page.clock.runFor(700); await expect(page).toHaveURL(/next/); await expect(page.locator('#moment')).toContainText('Bench press');
  await page.clock.runFor(5200); await expect(page.locator('#moment')).toBeHidden(); await tap(page, '.recs .rec'); await expect(page).not.toHaveURL(/next/);
});

// Two small things not fixed yet.
test('the milestone card goes when the workout is reopened', async ({ page }) => {
  await past(page, Array.from({ length: 9 }, (_, i) => ({ ago: 2 + i * 2, l: [['push-up', 0, 10]] })), ['push-up']); await go(page); await add(page, 'push-up', 9, 0); await tap(page, '#finish'); await tap(page, '#done'); await tap(page, '#reopen'); await expect(page.locator('#moment')).toBeHidden({ timeout: 1000 });
});
test('a best in reps names the reps it beat, not a set with a weight', async ({ page }) => {
  await past(page, [{ ago: 3, l: [['push-up', 0, 12]] }], ['push-up']); await go(page); await add(page, 'push-up', 5, 10); await add(page, 'push-up', 30, 0); await expect(page.locator('#moment')).toContainText('Before: 12 reps', { timeout: 1000 });
});
