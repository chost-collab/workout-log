// Saved workouts, warm-up sets, notes, the weekly goal, muscles not trained lately and supersets.
const { test, expect } = require('@playwright/test');
const fs = require('fs');

test.use({ viewport: { width: 412, height: 891 }, isMobile: true, hasTouch: true });
test.setTimeout(60000);
let errors;
test.beforeEach(async ({ page }) => { errors = []; page.on('pageerror', e => errors.push(e.message)); await page.clock.install({ time: new Date(2026, 5, 5, 18, 0) }); await page.goto('./'); });
test.afterEach(() => expect(errors).toEqual([]));

const x = i => 'x-' + i, day = d => `2026-0${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
const push = ['chest-press-machine', 'incline-dumbbell-press', 'overhead-triceps-extension'].map(x), pull = ['lat-pulldown', 'seated-cable-row', 'biceps-curl'].map(x), legs = ['leg-press', 'romanian-deadlift', 'calf-raise'].map(x);
const more = ['lateral-raise', 'shoulder-press-machine', 'pec-fly-machine', 'dumbbell-row', 'dumbbell-bench-press', 'bent-over-row', 'incline-fly'].map(x);
const places = { g: { name: 'Gym', items: [...push, ...pull, ...legs, ...more], at: 1, seen: 99 }, h: { name: 'Home', items: [x('push-up'), x('biceps-curl')], kit: { u: 'kg', w: { dumbbell: [1, 4.5, 10, 15] }, has: [] }, at: 2, seen: 99 } };
// Four finished workouts. Legs were last trained 16 days ago.
const history = () => { const out = { workouts: {} }; [[16, legs], [9, pull], [4, push], [2, pull]].forEach(([ago, l], n) => { const d = new Date(2026, 5, 5 - ago, 17), sets = {}; l.forEach((ex, j) => { for (let q = 0; q < 3; q++) sets[`w${n}-${j}${q}`] = { p: 'g', s: 'w' + n, ex, n: ex.slice(2), w: [40, 14, 20][j], r: 9 + q, u: 'kg', t: +d + (j * 3 + q) * 18e4 }; }); out['day.' + day(d)] = sets; out.workouts['w' + n] = { p: 'g', n: 'Gym', at: +d, end: +d + 27e5 }; }); return out; };
const seed = async (page, extra = {}) => { await page.evaluate(o => { for (const k in o) localStorage.setItem('workoutlog.' + k, JSON.stringify(o[k])); }, { collections: places, prefs: { main: { unit: 'kg', place: 'g' } }, ...history(), ...extra }); await page.reload(); };
const get = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem('workoutlog.' + k) || '{}'), k);
const live = async page => Object.values(await get(page, 'workouts')).find(w => !w.end), today = page => get(page, 'day.2026-06-05');
const calm = page => page.waitForTimeout(650), tap = async (page, s) => { await page.locator(s).first().tap(); await calm(page); };
const plan = async (page, areas = ['Chest', 'Back']) => { await tap(page, '#pl-g'); for (const a of areas) await page.tap('#ar-' + a); await tap(page, '#makeplan'); };
const names = page => page.locator('.prow .tx b').allInnerTexts(), mins = async page => Number((await page.textContent('#plansum')).match(/About (\d+)/)[1]);
const begin = async page => { await tap(page, '#startplan'); if (page.url().endsWith('#next')) await tap(page, '.recs .rec'); };
const next = page => page.locator('.box.next .hit').first().getAttribute('data-id'), log = async page => { await page.locator('.box.next .hit').first().tap(); await page.tap('#op1'); await page.tap('#op1'); await calm(page); };
const backup = async page => { await page.tap('#t-settings'); const [d] = await Promise.all([page.waitForEvent('download'), page.tap('#backup')]); return JSON.parse(fs.readFileSync(await d.path(), 'utf8')); };
const load = async (page, o) => { await page.setInputFiles('#file', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) }); await expect(page.locator('dialog')).toContainText('Restore this backup?'); };

test('warm-ups stay out of bests, totals, progress, suggestions and the plan', async ({ page }) => {
  await seed(page); await plan(page, ['Chest']); await begin(page); const first = await next(page), before = (await live(page)).plan;
  await expect(page.locator('#warm')).toContainText('Warm up first'); for (const i of [0, 1]) await tap(page, '#wu-' + i); await expect(page.locator('#warm')).toContainText('Warmed up');
  const sets = Object.values(await today(page)); expect(sets.map(s => [s.ex, s.wu, s.r])).toEqual([[first, 1, 10], [first, 1, 5]]); expect(sets[0].w).toBeLessThan(sets[1].w);
  expect((await live(page)).plan).toEqual(before); await expect(page.locator('#resting')).toBeHidden(); await expect(page.locator('#finish')).toHaveText('Cancel');
  const sums = () => page.evaluate(() => JSON.stringify([totalLifted(), days().map(d => listDay(d).length), groups().length, LIB.map(e => last(e.id)?.id)])), was = await sums();
  // A warm-up heavier than anything before must change nothing either.
  await page.evaluate(ex => addSet(ex, 12, 200, 1), first); expect(await sums()).toBe(was); expect((await live(page)).plan).toEqual(before);
  await tap(page, '#wu-0'); expect(Object.keys(await today(page))).toHaveLength(2);
  await log(page); await expect(page.locator('#warm')).toHaveCount(0); await tap(page, '#finish'); await expect(page.locator('.chips.wu')).toContainText('Warm-up'); await expect(page.locator('#best')).toHaveCount(0);
  await tap(page, '#done'); await tap(page, '#t-history'); await expect(page.locator('.day').first()).toContainText('1 set'); await expect(page.locator('.day').first()).toContainText('Warm-up');
  await page.tap('#t-progress'); await expect(page.locator('main, body').first()).not.toContainText('200 kg');
});

test('any set can be made a warm-up and back, but not the only one in a finished workout', async ({ page }) => {
  await seed(page); await tap(page, '#t-history'); await tap(page, '.day >> nth=0'); const chips = page.locator('.chips:not(.wu) button'), n = await chips.count();
  await chips.first().tap(); await page.tap('#setwu'); await expect(page.locator('#setwu')).toHaveAttribute('aria-pressed', 'true'); await page.tap('#saveset'); await expect(chips).toHaveCount(n - 1);
  await page.locator('.chips.wu button').tap(); await page.tap('#setwu'); await page.tap('#saveset'); await expect(chips).toHaveCount(n); await expect(page.locator('.chips.wu')).toHaveCount(0);
  await page.evaluate(() => { const l = groups()[0].sets; for (const s of l.slice(1)) putSet(s.d, s.id, null); render(); }); await chips.first().tap(); await page.tap('#setwu'); await page.tap('#saveset');
  await expect(page.locator('#toast')).toContainText('only set'); await expect(chips).toHaveCount(1);
});

test('cancelling after only warm-ups takes them away, and undo brings them back', async ({ page }) => {
  await seed(page); await plan(page, ['Chest']); await begin(page); await tap(page, '#wu-0'); await tap(page, '#finish'); expect(await today(page)).toEqual({}); expect(await live(page)).toBeUndefined();
  await page.tap('#toast button'); expect(Object.values(await today(page))).toHaveLength(1); await expect(page.locator('#wu-0')).toHaveAttribute('aria-pressed', 'true');
  await page.clock.fastForward(5 * 36e5); await page.reload(); expect(await live(page)).toBeUndefined(); expect(await today(page)).toEqual({});
  await plan(page, ['Chest']); await begin(page); await tap(page, '#nowarm'); await page.reload(); await expect(page.locator('#warm')).toHaveCount(0);
});

test('warm-ups on an exercise with no other sets still show in the workout', async ({ page }) => {
  await seed(page); await tap(page, '#go-g'); await tap(page, '#pt-all'); await page.tap('#b-x-leg-press'); await page.tap('#ot'); await page.tap('#setwu'); await page.tap('#logother'); await calm(page);
  await tap(page, '#today'); await expect(page.locator('.chips.wu button')).toHaveCount(1); await expect(page.locator('h3')).toContainText('Leg press'); await page.locator('.chips.wu button').tap(); await page.tap('#setwu'); await page.tap('#saveset'); await expect(page.locator('.chips:not(.wu) button')).toHaveCount(1);
});

test('supersets take turns, rest only after both, and save time', async ({ page }) => {
  await seed(page); await plan(page); const alone = await mins(page); await page.tap('#supersets'); await expect(page.locator('#supersets')).toHaveAttribute('aria-checked', 'true'); const paired = await mins(page); expect(paired).toBeLessThan(alone);
  await begin(page); const { plan: p } = await live(page), [a, b] = p.pairs[0]; await expect(page.locator('#mins')).toContainText(`about ${paired} min to go`);
  for (let i = 0; i < 3; i++) {
    expect(await next(page)).toBe(a); await log(page); await expect(page.locator('#resting')).toContainText('No rest yet'); expect(await next(page)).toBe(b);
    await log(page); if (i < 2) { await expect(page.locator('#resting')).not.toContainText('No rest yet'); await expect(page.locator('#resting')).toBeVisible(); }
  }
  await expect(page).toHaveURL(/#next$/); const done = (await live(page)).plan.log.map(l => l.s), sets = await today(page); expect(done.map(id => sets[id].ex)).toEqual([a, b, a, b, a, b]);
});

test('both superset switches undo cleanly and are remembered', async ({ page }) => {
  await seed(page); await plan(page); const was = await names(page), time = await mins(page); await page.tap('#supersets'); expect(await page.locator('.ssh').count()).toBeGreaterThan(0); const paired = await names(page);
  await page.tap('#freeonly'); const free = await names(page); expect(free).not.toEqual(paired); expect((await get(page, 'prefs')).main).toMatchObject({ ss: 1, ssf: 1 });
  await page.tap('#freeonly'); expect(await names(page)).toEqual(paired); await page.tap('#freeonly'); expect(await names(page)).toEqual(free);
  await page.tap('#supersets'); expect(await names(page)).toEqual(was); expect(await mins(page)).toBe(time); await expect(page.locator('.ssh')).toHaveCount(0);
  await page.tap('#supersets'); await tap(page, '#back'); await tap(page, '#makeplan'); expect(await names(page)).toEqual(free);
  // Swapping one while they are on keeps the new one, in the same spot, when they go off.
  await page.locator('[id^=sx-]').first().tap(); await calm(page); await tap(page, '.recs .rec'); const now = await names(page), fresh = now.find(n => !free.includes(n)); await page.tap('#supersets'); const off = await names(page);
  expect(fresh).toBeTruthy(); expect(off).toEqual([fresh, ...was.slice(1)]);
});

test('pairs can be undone and made by hand', async ({ page }) => {
  await seed(page); await plan(page); await page.tap('#supersets'); const n = await page.locator('.ssh').count(); await page.locator('.ssh button').first().tap(); await expect(page.locator('.ssh')).toHaveCount(n - 1);
  await page.tap('#pairing'); await page.locator('.pk').nth(0).tap(); await page.locator('.pk').nth(1).tap(); await expect(page.locator('.ssh')).toHaveCount(n); await page.tap('#toast button'); await expect(page.locator('.ssh')).toHaveCount(n - 1);
  await page.tap('#pairing'); await tap(page, '#back'); await tap(page, '#makeplan'); await expect(page.locator('.pk')).toHaveCount(0);
});

test('leaving out, deleting or adding an exercise mid-workout leaves the other pairs working', async ({ page }) => {
  await seed(page); await plan(page); await page.tap('#supersets'); await begin(page); const { plan: p } = await live(page), [a, b] = p.pairs[0], [c, d] = p.pairs[1];
  await log(page); await tap(page, '#sx-' + b); await tap(page, '#leaveout'); expect(await next(page)).toBe(a); await expect(page.locator('.box.next .tag')).toHaveText('Next'); await expect(page.locator('#resting')).not.toContainText('No rest yet');
  await log(page); await expect(page.locator('#resting')).not.toContainText('No rest yet'); await log(page); await tap(page, '.recs .rec'); expect(await next(page)).toBe(c); await expect(page.locator('.box.next .tag')).toHaveText('Superset');
  // Taken off the place altogether.
  await page.evaluate(d => { const { id, ...o } = here(); put('collections', id, { ...o, items: o.items.filter(i => i !== d) }); render(); }, d); await expect(page.locator('.box.next .tag')).toHaveText('Next'); await log(page); expect(await next(page)).toBe(c); await expect(page.locator('#resting')).not.toContainText('No rest yet');
  await page.evaluate(() => A.addto({ id: 'x-leg-press' })); expect((await live(page)).plan.list.at(-1).ex).toBe('x-leg-press'); await expect(page.locator('#mins')).toContainText('min to go');
});

test('a workout can be saved, started, changed, renamed and deleted', async ({ page }) => {
  await seed(page); await plan(page); await page.tap('#supersets'); await page.tap('#keepplan'); await page.fill('#rname', 'Push and pull'); await page.tap('#savesaved'); await expect(page.locator('h1')).toHaveText('Push and pull'); await expect(page.locator('#updsaved')).toHaveCount(0);
  const saved = Object.values(await get(page, 'plans'))[0]; expect(saved.pairs.length).toBeGreaterThan(0); expect(saved.list[0]).toEqual({ ex: expect.any(String), sets: 3 });
  await page.locator('.ssh button').first().tap(); await tap(page, '#updsaved'); expect(Object.values(await get(page, 'plans'))[0].pairs).toHaveLength(saved.pairs.length - 1); await expect(page.locator('#updsaved')).toHaveCount(0);
  await page.tap('#renamesaved'); await page.fill('#rname', 'Upper'); await page.press('#rname', 'Enter'); await expect(page.locator('h1')).toHaveText('Upper'); await page.goto('./'); await page.reload();
  await expect(page.locator('[id^=sv-]')).toContainText('Upper'); await tap(page, '[id^=sv-]'); await expect(page.locator('#updsaved')).toHaveCount(0); await tap(page, '#back');
  await tap(page, '[data-a=startsaved]'); expect((await live(page)).plan).toMatchObject({ title: 'Upper', list: saved.list.map(q => ({ ex: q.ex })) }); await log(page); await tap(page, '#finish'); await tap(page, '#done'); await tap(page, '#t-history'); await expect(page.locator('.day').first()).toContainText('Upper, Gym');
  await tap(page, '#t-home'); await tap(page, '[id^=sv-]'); await tap(page, '#dropsaved'); await expect(page.locator('[id^=sv-]')).toHaveCount(0); await page.tap('#toast button'); await expect(page.locator('[id^=sv-]')).toHaveCount(1);
});

test('a finished workout can be saved from History', async ({ page }) => {
  await seed(page); await tap(page, '#t-history'); await tap(page, '.day >> nth=0'); await page.tap('#keepdone'); await page.fill('#rname', '<b>Pull</b>'); await page.tap('#savesaved'); expect(Object.values(await get(page, 'plans'))[0]).toMatchObject({ n: '<b>Pull</b>', p: 'g', list: pull.map(ex => ({ ex, sets: 3 })) });
  await tap(page, '#back'); await tap(page, '#t-home'); await expect(page.locator('[id^=sv-] b')).toHaveText('<b>Pull</b>');
});

test('notes belong to one place', async ({ page }) => {
  await seed(page); await tap(page, '#go-g'); await tap(page, '#pt-all'); await tap(page, '#h-x-biceps-curl'); await page.tap('#note'); await page.fill('#notein', '<i>Bench 4</i>'); await page.tap('#savenote'); await expect(page.locator('#note')).toContainText('Your note at Gym'); await expect(page.locator('#note b')).toHaveText('<i>Bench 4</i>');
  await tap(page, '#back'); await page.tap('#b-x-biceps-curl'); await expect(page.locator('.box .nt')).toHaveText('<i>Bench 4</i>'); await tap(page, '#finish');
  await tap(page, '#go-h'); await tap(page, '#pt-all'); await page.tap('#b-x-biceps-curl'); await expect(page.locator('.nt')).toHaveCount(0); expect(await get(page, 'notes')).toEqual({ 'x-biceps-curl': { g: '<i>Bench 4</i>' } });
  await page.tap('#bk'); await tap(page, '#finish'); await tap(page, '#go-g'); await tap(page, '#pt-all'); await tap(page, '#h-x-biceps-curl'); await page.tap('#note'); await page.fill('#notein', ' '); await page.tap('#savenote'); expect(await get(page, 'notes')).toEqual({});
});

test('a weekly goal counts days trained and weeks in a row', async ({ page }) => {
  await seed(page); await tap(page, '#t-history'); await page.tap('#goal'); await page.tap('#gl-3'); await expect(page.locator('.goal')).toContainText('1 more to reach your goal'); await expect(page.locator('.goal')).toContainText('2 of 3 days');
  await page.tap('#goal'); await page.tap('#gl-2'); await expect(page.locator('.goal')).toContainText('Goal met'); await page.tap('#goal'); await page.tap('#gl-1'); await expect(page.locator('.goal')).toContainText('weeks in a row');
  await tap(page, '#t-home'); await expect(page.locator('.top')).toContainText('2 of 1 day done this week'); await tap(page, '#t-history'); await page.tap('#goal'); await page.tap('#nogoal'); await expect(page.locator('#goal')).toHaveText('Set a weekly goal');
});

test('muscles not trained lately are shown, with a workout for them', async ({ page }) => {
  await seed(page); await expect(page.locator('#miss')).toContainText('16 days ago'); await expect(page.locator('#miss')).not.toContainText('Chest'); await tap(page, '#missedplan'); expect((await names(page)).length).toBeGreaterThan(1); await begin(page); expect((await live(page)).plan.title).toBeTruthy(); await expect(page.locator('#miss')).toHaveCount(0);
});

test('a backup holds all of it, and restoring brings it back', async ({ page }) => {
  await seed(page); await plan(page); await page.tap('#supersets'); await page.tap('#keepplan'); await page.fill('#rname', 'Upper'); await page.tap('#savesaved'); await begin(page); for (const i of [0, 1]) await tap(page, '#wu-' + i); await log(page); await tap(page, '#finish'); await tap(page, '#done');
  await page.evaluate(() => { put('notes', 'x-leg-press', { g: 'Seat 3' }); setPref({ goal: 3, ssf: 1 }); const w = Object.entries(all('workouts')).find(([, w]) => w.plan); putWorkout(w[0], { ...w[1], nowu: 1 }); });
  const keys = ['plans', 'notes', 'workouts', 'day.2026-06-05'], was = {}; for (const k of keys) was[k] = await get(page, k); const o = await backup(page); expect(Number.isNaN(Date.parse(o.saved))).toBe(false);
  await page.evaluate(() => go('reset')); for (const t of ['1 saved workout', '1 note on exercises', 'Your weekly goal']) await expect(page.locator('.wipe')).toContainText(t);
  await calm(page); await page.tap('#erase'); await expect(page.locator('#erased')).toBeVisible(); expect(await page.evaluate(() => Object.keys(localStorage).filter(k => /plans|notes/.test(k)))).toEqual([]);
  await load(page, o); await expect(page.locator('dialog')).toContainText('1 saved workout and your notes'); await page.tap('#restore'); for (const k of keys) expect(await get(page, k)).toEqual(was[k]); expect((await get(page, 'prefs')).main).toMatchObject({ goal: 3, ss: 1, ssf: 1 });
});

test('restoring follows a place that was set up again, keeps other notes, and drops nonsense', async ({ page }) => {
  await seed(page, { notes: { 'x-leg-press': { h: 'Mine' } } }); const file = { format: 'workout-log-backup', v: 1, saved: new Date(2026, 5, 1).toISOString(), collections: { z: { ...places.g } }, days: {}, prefs: { main: { unit: 'kg', place: 'z', goal: 99, ss: 'x' } },
    plans: { a: { n: 'Legs', p: 'z', list: [{ ex: 'x-leg-press', sets: 3 }, { ex: 'x-biceps-curl', sets: 3 }], pairs: [['x-leg-press', 'x-biceps-curl'], ['x-leg-press', 'x-gone']] }, b: { n: 'Empty', p: 'z', list: [] }, c: 5 }, notes: { 'x-leg-press': { z: 'Seat 3', q: 7 }, 'x-calf-raise': 'no' } };
  await page.evaluate(() => { const c = all('collections').g; put('collections', 'g', null); put('collections', 'new', c); }); await page.tap('#t-settings'); await load(page, file); await page.tap('#restore');
  const plans = await get(page, 'plans'); expect(Object.keys(plans)).toEqual(['a']); expect(plans.a).toMatchObject({ p: 'new', pairs: [['x-leg-press', 'x-biceps-curl']] }); expect(await get(page, 'notes')).toEqual({ 'x-leg-press': { h: 'Mine', new: 'Seat 3' } });
  const main = (await get(page, 'prefs')).main; expect(main.goal).toBeUndefined(); expect(main.ss).toBeUndefined(); await tap(page, '#t-home'); await expect(page.locator('[id^=sv-]')).toContainText('Legs');
});
